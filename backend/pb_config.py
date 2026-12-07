"""Connection settings for the PocketBase scripts.

Values come from environment variables, or from the `.env` file in the repo root
(not committed). See `.env.example` for the variable names.
"""
import os

# This module lives in backend/, one level below the repo root.
REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCHEMA_FILE = os.path.join(REPO_ROOT, "pocketbase", "schema", "transit_collections.json")
_ENV_FILE = os.path.join(REPO_ROOT, ".env")


def _load_env_file(path):
    # Minimal KEY=VALUE reader so the scripts need no extra library.
    # Variables already set in the environment win over the file.
    if not os.path.isfile(path):
        return
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            os.environ.setdefault(key, value)


def _required(name):
    value = os.environ.get(name, "").strip()
    if not value:
        raise SystemExit(
            f"Missing {name}. Set it in the environment or in .env (see .env.example)."
        )
    return value


_load_env_file(_ENV_FILE)

TRANSIT_URL = os.environ.get("TRANSIT_URL", "http://localhost:8093").rstrip("/")
ACCOUNT_URL = os.environ.get("ACCOUNT_URL", "http://localhost:8094").rstrip("/")
ADMIN_EMAIL = _required("PB_ADMIN_EMAIL")
ADMIN_PASS = _required("PB_ADMIN_PASSWORD")
