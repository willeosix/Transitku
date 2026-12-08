import json
import urllib.error
import urllib.parse
import urllib.request

from pb_config import ACCOUNT_URL, ADMIN_EMAIL, ADMIN_PASS, SCHEMA_FILE, TRANSIT_URL


def pb_req(base_url, method, path, data=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = token
    body = json.dumps(data).encode("utf-8") if data is not None else None
    req = urllib.request.Request(f"{base_url}{path}", data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"{method} {base_url}{path} -> {exc.code}: {detail}") from exc

def auth_superuser(base_url):
    res = pb_req(
        base_url,
        "POST",
        "/api/collections/_superusers/auth-with-password",
        {"identity": ADMIN_EMAIL, "password": ADMIN_PASS},
    )
    return res["token"]

def ensure_fields(base_url, token, collection_name, required_fields, rules=None):
    col = pb_req(base_url, "GET", f"/api/collections/{collection_name}", token=token)
    existing = col.get("fields", [])
    existing_names = {f["name"] for f in existing}
    updated = list(existing)
    changed = False

    for field in required_fields:
        if field["name"] not in existing_names:
            updated.append(field)
            changed = True

    payload = {"fields": updated}
    if rules:
        for k, v in rules.items():
            if col.get(k) != v:
                payload[k] = v
                changed = True

    if changed:
        pb_req(base_url, "PATCH", f"/api/collections/{col['id']}", payload, token=token)
        print(f"Updated collection {collection_name} on {base_url}")
    else:
        print(f"Collection {collection_name} on {base_url} already up to date")

# Public demo account for graders and teammates, documented in README section 3. Not a secret.
DEMO_USER = {
    "name": "Demo Komuter ITB",
    "email": "demo@transitku.id",
    "password": "transitku123",
}

def ensure_demo_user(token):
    query = urllib.parse.quote(f"email='{DEMO_USER['email']}'")
    found = pb_req(ACCOUNT_URL, "GET", f"/api/collections/users/records?filter=({query})", token=token)
    if found.get("items"):
        print(f"Demo user {DEMO_USER['email']} already exists")
        return
    pb_req(
        ACCOUNT_URL,
        "POST",
        "/api/collections/users/records",
        {
            "name": DEMO_USER["name"],
            "email": DEMO_USER["email"],
            "password": DEMO_USER["password"],
            "passwordConfirm": DEMO_USER["password"],
            "verified": True,
        },
        token=token,
    )
    print(f"Created demo user {DEMO_USER['email']}")

# Same rule as pocketbase/pb_hooks/report_rules.js, which scores new reports. Keep both in step.
# Same area as BANDUNG_BOUNDS in pocketbase/pb_hooks/report_rules.js (all MJT stops plus about 1 km).
BANDUNG_BOUNDS = {"min_lat": -7.06, "max_lat": -6.83, "min_lon": 107.45, "max_lon": 107.79}
TRUST_IN_BANDUNG = 90
TRUST_OUTSIDE_BANDUNG = 55
TRUST_NO_GPS = 75
TRUST_MOCKED = 30
TRUST_FULL_FAR = 50

# Older versions of this script filled reports without GPS with the Bandung centre point.
FAKE_REPORT_POINT = (-6.9147, 107.6098)
# Sample reports from the removed seed_transitku.sh.
SAMPLE_REPORTERS = {"Raka Komuter", "Nadia Mahasiswa"}
SAMPLE_PREFIX = "(Contoh) "

def report_trust_score(lat, lon, location_mocked=False):
    if location_mocked:
        return TRUST_MOCKED
    if not lat and not lon:
        return TRUST_NO_GPS
    inside = (BANDUNG_BOUNDS["min_lat"] <= lat <= BANDUNG_BOUNDS["max_lat"]
              and BANDUNG_BOUNDS["min_lon"] <= lon <= BANDUNG_BOUNDS["max_lon"])
    return TRUST_IN_BANDUNG if inside else TRUST_OUTSIDE_BANDUNG

def fix_existing_reports(token):
    """Brings reports created before the server-side rules in line with them.

    Never invents data: a report without GPS stays without GPS, and a missing report_type stays missing.
    """
    page = 1
    while True:
        res = pb_req(TRANSIT_URL, "GET", f"/api/collections/crowd_reports/records?perPage=200&page={page}", token=token)
        for rep in res.get("items", []):
            lat = rep.get("latitude") or 0
            lon = rep.get("longitude") or 0
            patch = {}
            if (lat, lon) == FAKE_REPORT_POINT:
                lat, lon = 0, 0
                patch["latitude"] = 0
                patch["longitude"] = 0
            score = report_trust_score(lat, lon, bool(rep.get("location_mocked")))
            # The server lowers a FULL report sent far from the bus. That distance is not stored,
            # so this script keeps the lowered score instead of raising it again.
            if rep.get("trust_score") == TRUST_FULL_FAR and rep.get("report_type") == "FULL":
                score = TRUST_FULL_FAR
            if rep.get("trust_score") != score:
                patch["trust_score"] = score
            # Nobody reviews reports, so none is verified.
            if rep.get("is_verified"):
                patch["is_verified"] = False
            note = rep.get("note") or ""
            if rep.get("reporter_name") in SAMPLE_REPORTERS and not note.startswith(SAMPLE_PREFIX):
                patch["note"] = SAMPLE_PREFIX + note
            if patch:
                pb_req(TRANSIT_URL, "PATCH", f"/api/collections/crowd_reports/records/{rep['id']}", patch, token=token)
        if page >= res.get("totalPages", 1):
            break
        page += 1

def main():
    t_token = auth_superuser(TRANSIT_URL)
    a_token = auth_superuser(ACCOUNT_URL)

    ensure_fields(
        TRANSIT_URL,
        t_token,
        "corridors",
        [
            {
                "name": "mode",
                "type": "select",
                "maxSelect": 1,
                "values": ["Bus Kota", "KRL", "Angkot"],
                "required": False,
            },
            # Route line back from destination to origin (polyline is origin to destination).
            # Encoded polyline, same format as polyline. Filled by sync_mjt_bandung.py.
            {"name": "polyline_return", "type": "text", "required": False},
        ],
    )

    ensure_fields(
        TRANSIT_URL,
        t_token,
        "stops",
        [
            {
                "name": "facilities",
                "type": "text",
                "required": False,
            },
            # Direction of travel this stop serves (the route's terminal), e.g. "Alun-Alun Bandung".
            {"name": "toward", "type": "text", "required": False},
        ],
    )

    stops_col_id = pb_req(TRANSIT_URL, "GET", "/api/collections/stops", token=t_token)["id"]
    ensure_fields(
        TRANSIT_URL,
        t_token,
        "vehicles",
        [
            # Direction of travel reported by the operator; matches stops.toward.
            {"name": "toward", "type": "text", "required": False},
            # Next stop ahead in that direction; empty at the end of the route or when unknown.
            {
                "name": "next_stop",
                "type": "relation",
                "collectionId": stops_col_id,
                "maxSelect": 1,
                "cascadeDelete": False,
                "required": False,
            },
            # More than 300 m from the line of its own direction (depot trip, detour). Set by
            # telemetry_worker.py, which then leaves next_stop and the ETA empty.
            {"name": "off_route", "type": "bool", "required": False},
            # Time of the last write by the telemetry worker, so clients can tell stale positions.
            {"name": "updated", "type": "autodate", "onCreate": True, "onUpdate": True},
        ],
    )

    ensure_fields(
        TRANSIT_URL,
        t_token,
        "crowd_reports",
        [
            {
                "name": "report_type",
                "type": "select",
                "maxSelect": 1,
                "values": ["FULL", "QUEUE", "TRAFFIC"],
                "required": False,
            },
            {"name": "latitude", "type": "number", "required": False},
            {"name": "longitude", "type": "number", "required": False},
            {"name": "trust_score", "type": "number", "required": False},
            {"name": "created", "type": "autodate", "onCreate": True, "onUpdate": False},
            # Set by the app when the phone reports a mock (fake) location. Lowers trust_score.
            {"name": "location_mocked", "type": "bool", "required": False},
            # Optional photo evidence. PocketBase checks the real content type, not the file name.
            {
                "name": "photo",
                "type": "file",
                "maxSelect": 1,
                "maxSize": 2 * 1024 * 1024,
                "mimeTypes": ["image/jpeg", "image/png", "image/webp"],
                "thumbs": ["400x0"],
                "protected": False,
                "required": False,
            },
        ],
    )

    ensure_fields(
        ACCOUNT_URL,
        a_token,
        "users",
        [
            {
                "name": "favorite_corridors",
                "type": "json",
                "required": False,
            }
        ],
        rules={
            "viewRule": "id = @request.auth.id",
            "updateRule": "id = @request.auth.id",
        },
    )
    ensure_demo_user(a_token)

    # Corridors, stops and vehicles come only from the live MJT source (sync_mjt_bandung.py);
    # this script creates no sample transit data.
    fix_existing_reports(t_token)

    all_cols = pb_req(TRANSIT_URL, "GET", "/api/collections?perPage=50", token=t_token).get("items", [])
    transit_cols = [c for c in all_cols if c["name"] in ("corridors", "stops", "vehicles", "crowd_reports")]
    with open(SCHEMA_FILE, "w", encoding="utf-8") as fh:
        json.dump(transit_cols, fh, indent=2)

    print("Schema update, seed, and export complete.")

if __name__ == "__main__":
    main()
