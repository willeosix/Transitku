"""Creates the transit collections on a fresh transit-service from pb_schema/transit_collections.json.

Run once on a new PocketBase, before update_schema_and_seed.py (which only adds fields to
collections that already exist). Existing collections are updated, none are deleted.
"""
import json
import os
import urllib.error
import urllib.request

from pb_config import ADMIN_EMAIL, ADMIN_PASS, TRANSIT_URL

SCHEMA_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "pb_schema", "transit_collections.json")


def pb_req(method, path, data=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = token
    body = json.dumps(data).encode("utf-8") if data is not None else None
    req = urllib.request.Request(f"{TRANSIT_URL}{path}", data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"{method} {TRANSIT_URL}{path} -> {exc.code}: {detail}") from exc


def main():
    token = pb_req(
        "POST",
        "/api/collections/_superusers/auth-with-password",
        {"identity": ADMIN_EMAIL, "password": ADMIN_PASS},
    )["token"]
    with open(SCHEMA_FILE, encoding="utf-8") as fh:
        collections = json.load(fh)
    pb_req("PUT", "/api/collections/import", {"collections": collections, "deleteMissing": False}, token=token)
    names = [c["name"] for c in collections]
    print(f"Imported {len(names)} collections into {TRANSIT_URL}: {', '.join(names)}")


if __name__ == "__main__":
    main()
