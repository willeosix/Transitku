"""Creates or updates the PocketBase superuser in both docker compose services from .env.

Uses the same reader as the other scripts (pb_config.py), so Windows line endings or quotes
in .env cannot make the stored password differ from the one the scripts log in with.
Prints only the result, never the credentials.
"""
import os
import subprocess

from pb_config import ADMIN_EMAIL, ADMIN_PASS

SERVICES = ("transit-service", "account-service")
REPO_DIR = os.path.dirname(os.path.abspath(__file__))


def main():
    failed = False
    for svc in SERVICES:
        result = subprocess.run(
            ["docker", "compose", "exec", "-T", svc, "pocketbase", "superuser", "upsert",
             ADMIN_EMAIL, ADMIN_PASS, "--dir=/pb_data"],
            cwd=REPO_DIR, capture_output=True, text=True,
        )
        if result.returncode == 0:
            print(f"{svc}: superuser {ADMIN_EMAIL} saved")
        else:
            failed = True
            detail = (result.stderr or result.stdout).replace(ADMIN_PASS, "<redacted>").strip()
            print(f"{svc}: failed ({result.returncode}): {detail[:300]}")
    raise SystemExit(1 if failed else 0)


if __name__ == "__main__":
    main()
