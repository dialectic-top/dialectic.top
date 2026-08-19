#!/usr/bin/env python3
"""One-shot Cloudflare deployment via the public API (stdlib only).

Usage:
  export CLOUDFLARE_API_TOKEN=...   # scoped token, see deploy/README.md
  python3 deploy/deploy.py

What it does:
  1. ensures the D1 database exists (creates + initializes if missing)
  2. uploads static assets (dist/public) through an upload session
  3. uploads the Worker (dist-worker/worker.js) with D1/assets/vars/secret bindings
  4. attaches the custom domain dialectic.top to the Worker
  5. prints the health-check result

APP_SECRET is read from .env (never hard-coded here).
"""
import base64
import hashlib
import json
import os
import pathlib
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
API = "https://api.cloudflare.com/client/v4"
ACCOUNT_ID = "7a2172e4dbc21bd9dc290c94e85a081c"
ZONE_ID = "015d7b24686a07c2b1768f4aa3d4fb77"  # dialectic.top
SCRIPT = "dialectic"
D1_NAME = "dialectic-db"
HOSTNAME = "dialectic.top"
COMPAT_DATE = "2026-08-19"

TOKEN = os.environ.get("CLOUDFLARE_API_TOKEN", "").strip()
if not TOKEN:
    sys.exit("CLOUDFLARE_API_TOKEN is not set")


def load_env_file():
    env = {}
    for line in (ROOT / ".env").read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip()
    return env


def cf(method, path, body=None, token=TOKEN, raw=None, ctype=None):
    req = urllib.request.Request(
        API + path,
        method=method,
        data=raw if raw is not None else (json.dumps(body).encode() if body is not None else None),
    )
    req.add_header("Authorization", f"Bearer {token}")
    if raw is not None:
        req.add_header("Content-Type", ctype or "application/octet-stream")
    elif body is not None:
        req.add_header("Content-Type", "application/json")
    with urllib.request.urlopen(req) as resp:
        data = json.loads(resp.read())
    if not data.get("success", True):
        raise RuntimeError(f"{method} {path} failed: {data.get('errors')}")
    return data.get("result")


def multipart(parts):
    """parts: list of (name, filename, content_type, bytes | str)"""
    boundary = "----dialecticdeploy"
    out = b""
    for name, filename, ctype, data in parts:
        head = f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"'
        if filename:
            head += f'; filename="{filename}"'
        head += f"\r\nContent-Type: {ctype}\r\n\r\n"
        out += head.encode()
        out += data if isinstance(data, bytes) else data.encode()
        out += b"\r\n"
    out += f"--{boundary}--\r\n".encode()
    return out, f"multipart/form-data; boundary={boundary}"


def main():
    env = load_env_file()

    # --- 1. D1 -------------------------------------------------------------
    dbs = cf("GET", f"/accounts/{ACCOUNT_ID}/d1/database")
    db = next((d for d in dbs if d["name"] == D1_NAME), None)
    if db is None:
        db = cf("POST", f"/accounts/{ACCOUNT_ID}/d1/database",
                {"name": D1_NAME, "primary_location_hint": "apac"})
        print(f"[d1] created {db['uuid']}")
    db_id = db["uuid"]
    # Idempotent seeding: apply schema+data only when the topics table is
    # missing or empty (INSERTs use explicit ids and would fail on re-run).
    try:
        res = cf("POST", f"/accounts/{ACCOUNT_ID}/d1/database/{db_id}/query",
                 {"sql": "SELECT count(*) AS n FROM topics;"})
        n = res[0]["results"][0]["n"]
    except Exception:
        n = 0
    if n == 0:
        sql = (ROOT / "deploy/d1-init.sql").read_text(encoding="utf-8")
        cf("POST", f"/accounts/{ACCOUNT_ID}/d1/database/{db_id}/query", {"sql": sql})
        print(f"[d1] schema+seed applied to {db_id}")
    else:
        print(f"[d1] {D1_NAME} already has {n} topics — keeping existing data")

    # --- 2. static assets ----------------------------------------------------
    files = {}
    for p in sorted((ROOT / "dist/public").rglob("*")):
        if p.is_file():
            rel = "/" + p.relative_to(ROOT / "dist/public").as_posix()
            files[rel] = p.read_bytes()
    manifest = {
        rel: {"hash": hashlib.sha256(data).hexdigest()[:32], "size": len(data)}
        for rel, data in files.items()
    }
    session = cf("POST", f"/accounts/{ACCOUNT_ID}/workers/scripts/{SCRIPT}/assets-upload-session",
                 {"manifest": manifest})
    upload_jwt = session["jwt"]
    by_hash = {v["hash"]: rel for rel, v in manifest.items()}
    completion_jwt = upload_jwt
    mimes = {".html": "text/html", ".js": "text/javascript", ".css": "text/css",
             ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
             ".ico": "image/x-icon", ".map": "application/json"}
    for bucket in session.get("buckets", []):
        parts = []
        for h in bucket:
            rel = by_hash[h]
            ext = pathlib.Path(rel).suffix.lower()
            parts.append((h, h, mimes.get(ext, "application/null"),
                          base64.b64encode(files[rel]).decode()))
        raw, ctype = multipart(parts)
        req = urllib.request.Request(
            f"{API}/accounts/{ACCOUNT_ID}/workers/assets/upload?base64=true",
            method="POST", data=raw)
        req.add_header("Authorization", f"Bearer {upload_jwt}")
        req.add_header("Content-Type", ctype)
        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read())
        if data.get("result", {}).get("jwt"):
            completion_jwt = data["result"]["jwt"]
        print(f"[assets] uploaded bucket of {len(bucket)} file(s)")
    print("[assets] upload complete")

    # --- 3. worker script ----------------------------------------------------
    worker_js = (ROOT / "dist-worker/worker.js").read_bytes()
    metadata = {
        "main_module": "worker.js",
        "compatibility_date": COMPAT_DATE,
        "bindings": [
            {"type": "d1", "name": "DB", "id": db_id},
            {"type": "assets", "name": "ASSETS"},
            {"type": "plain_text", "name": "APP_ID", "text": env["APP_ID"]},
            {"type": "plain_text", "name": "KIMI_AUTH_URL", "text": env["KIMI_AUTH_URL"]},
            {"type": "plain_text", "name": "KIMI_OPEN_URL", "text": env["KIMI_OPEN_URL"]},
            {"type": "plain_text", "name": "OWNER_UNION_ID", "text": env["OWNER_UNION_ID"]},
            {"type": "plain_text", "name": "DB_DRIVER", "text": "sqlite"},
            {"type": "plain_text", "name": "DATABASE_URL", "text": "d1://local"},
            {"type": "plain_text", "name": "NODE_ENV", "text": "production"},
            {"type": "secret_text", "name": "APP_SECRET", "text": env["APP_SECRET"]},
        ],
        "assets": {"jwt": completion_jwt},
    }
    raw, ctype = multipart([
        ("metadata", None, "application/json", json.dumps(metadata)),
        ("worker.js", "worker.js", "application/javascript+module", worker_js),
    ])
    cf("PUT", f"/accounts/{ACCOUNT_ID}/workers/scripts/{SCRIPT}", raw=raw, ctype=ctype)
    print(f"[worker] {SCRIPT} deployed ({len(worker_js)} bytes)")

    # --- 4. custom domain ----------------------------------------------------
    cf("PUT", f"/accounts/{ACCOUNT_ID}/workers/domains",
       {"hostname": HOSTNAME, "service": SCRIPT, "zone_id": ZONE_ID})
    print(f"[domain] {HOSTNAME} attached")

    print(f"\nDone. Verify: https://{HOSTNAME}/api/health")


if __name__ == "__main__":
    main()
