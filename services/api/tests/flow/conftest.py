"""
End-to-end hackathon flow tests.

Run from services/api:
    .venv/Scripts/python -m pytest tests/flow -q          (Windows)
    .venv/bin/python -m pytest tests/flow -q              (Linux/macOS)

By default this starts its own API server on port 8765 against a throwaway database
(studlyf_flowtest_<random>, dropped at the end) using MONGO_URL from .env, with emails
logged instead of sent. To point at an already running server instead, set
FLOW_BASE_URL (and FLOW_DB_NAME to the database it uses, for reading verification tokens).

The test modules run in order (test_01 ... test_06) and share state through the
`flow` fixture: each step builds on the accounts and hackathon the previous step created.
"""
from __future__ import annotations

import os
import secrets
import socket
import subprocess
import sys
import time
import uuid
from pathlib import Path

import httpx
import pytest
from dotenv import dotenv_values
from pymongo import MongoClient

API_DIR = Path(__file__).resolve().parents[2]
PASSWORD = "Flow#Test2026"
SUPER_ADMIN_EMAIL = "boss@flowtest.studlyf.dev"  # listed in SUPER_ADMIN_EMAILS for the spawned server


def _free_port(preferred: int = 8765) -> int:
    with socket.socket() as s:
        try:
            s.bind(("127.0.0.1", preferred))
            return preferred
        except OSError:
            s.bind(("127.0.0.1", 0))
            return s.getsockname()[1]


@pytest.fixture(scope="session")
def settings():
    file_env = dotenv_values(API_DIR / ".env")
    mongo_url = os.getenv("MONGO_URL") or file_env.get("MONGO_URL")
    if not mongo_url:
        pytest.exit("MONGO_URL is not set (services/api/.env or environment)", returncode=2)
    return {"mongo_url": mongo_url, "file_env": file_env}


@pytest.fixture(scope="session")
def server(settings):
    """Base URL and database name of the API under test."""
    if os.getenv("FLOW_BASE_URL"):
        db_name = os.getenv("FLOW_DB_NAME") or settings["file_env"].get("DB_NAME") or "studlyf"
        yield {"base_url": os.environ["FLOW_BASE_URL"].rstrip("/"), "db_name": db_name}
        return

    db_name = f"studlyf_flowtest_{secrets.token_hex(4)}"
    port = _free_port()
    env = {
        **os.environ,
        **{k: v for k, v in settings["file_env"].items() if v is not None},
        "MONGO_URL": settings["mongo_url"],
        "DB_NAME": db_name,
        "EMAIL_MODE": "console",
        "EMAIL_CONSOLE_COUNTS_AS_SENT": "1",
        "ENVIRONMENT": "development",
        "REQUIRE_EMAIL_VERIFICATION": "on",
        "REQUIRE_ORGANIZER_APPROVAL": "off",
        "ORGANIZER_PUBLISH_RESULTS": "on",
        "SUPER_ADMIN_EMAILS": SUPER_ADMIN_EMAIL,
        "FRONTEND_URL": "http://localhost:3000",
        "RENDER_EXTERNAL_URL": f"http://127.0.0.1:{port}",
        "PYTHONUNBUFFERED": "1",
    }
    log_path = API_DIR / "tests" / "flow" / "server.log"
    log = open(log_path, "w", encoding="utf-8")
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "main:app", "--port", str(port), "--log-level", "warning"],
        cwd=API_DIR, env=env, stdout=log, stderr=subprocess.STDOUT,
    )
    base_url = f"http://127.0.0.1:{port}"
    probe = httpx.Client(timeout=5)  # one client: creating an httpx client costs ~2s on Windows
    deadline = time.time() + 120
    while time.time() < deadline:
        if proc.poll() is not None:
            log.close()
            MongoClient(settings["mongo_url"]).drop_database(db_name)
            pytest.exit(f"API server exited during startup; see {log_path}", returncode=2)
        try:
            if probe.get(f"{base_url}/health").status_code == 200:
                break
        except httpx.HTTPError:
            pass
        time.sleep(0.5)
    else:
        proc.kill()
        probe.close()
        MongoClient(settings["mongo_url"]).drop_database(db_name)
        pytest.exit(f"API server did not become healthy; see {log_path}", returncode=2)

    probe.close()
    yield {"base_url": base_url, "db_name": db_name}

    proc.terminate()
    try:
        proc.wait(timeout=15)
    except subprocess.TimeoutExpired:
        proc.kill()
    log.close()
    MongoClient(settings["mongo_url"]).drop_database(db_name)


@pytest.fixture(scope="session")
def db(settings, server):
    """Direct database handle, used only to read what a user would get by email (tokens)."""
    client = MongoClient(settings["mongo_url"])
    yield client[server["db_name"]]
    client.close()


@pytest.fixture(scope="session")
def api(server):
    with httpx.Client(base_url=server["base_url"], timeout=30) as client:
        yield client


@pytest.fixture(scope="session")
def flow():
    """State shared by the ordered flow modules."""
    return {}


def auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def unique_email(prefix: str) -> str:
    return f"{prefix}.{uuid.uuid4().hex[:10]}@flowtest.studlyf.dev"


def signup(api: httpx.Client, role: str, **extra) -> dict:
    email = extra.pop("email", None) or unique_email(role)
    body = {"email": email, "password": PASSWORD, "full_name": extra.pop("full_name", f"Flow {role.title()}"), "role": role, **extra}
    r = api.post("/api/auth/signup", json=body)
    assert r.status_code == 200, r.text
    return {"email": email, "password": PASSWORD, **body}


def verify(api: httpx.Client, db, email: str) -> None:
    doc = db.email_verifications.find_one({"email": email})
    assert doc, f"no verification token stored for {email}"
    r = api.post("/api/auth/verify-email", json={"token": doc["token"]})
    assert r.status_code == 200, r.text


def login(api: httpx.Client, email: str, password: str = PASSWORD) -> dict:
    r = api.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    # Login also sets a `token` cookie; drop it so every call proves its own Bearer token
    api.cookies.clear()
    body = r.json()
    return {"token": body["access_token"], "user": body["user"]}


def new_account(api: httpx.Client, db, role: str, **extra) -> dict:
    """Sign up, verify by the emailed link, and log in. Returns {token, user, email}."""
    info = signup(api, role, **extra)
    verify(api, db, info["email"])
    session = login(api, info["email"])
    return {**session, "email": info["email"]}
