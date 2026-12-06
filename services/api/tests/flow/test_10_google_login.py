"""Step 10: "Continue with Google".

The endpoint calls Google to check tokens, so these tests swap the verifier for a stub. That only works
when the API runs inside the test process (the in-memory demo harness: PYTHONPATH=scripts/demo
python -m pytest -p mockmongo tests/flow); against a separate server they are skipped. The token
checks themselves are unit-tested in tests/test_google_auth.py.
"""
import os
import sys

import pytest

from conftest import auth, new_account

pytestmark = pytest.mark.skipif("main" not in sys.modules, reason="needs the API in this process (mockmongo harness)")


@pytest.fixture(autouse=True)
def stub_google(monkeypatch):
    from routes import google_auth_routes as ga

    def fake_verify(credential, client_id):
        # credential format for tests: "<sub>|<email>|<verified>"
        sub, email, verified = credential.split("|")
        if verified != "yes":
            raise ValueError("unverified")
        return {"sub": sub, "email": email, "email_verified": True, "name": "Google Person", "picture": "https://x/p.png"}

    monkeypatch.setattr(ga, "_verify", fake_verify)
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "test-client.apps.googleusercontent.com")
    yield


def test_config_reports_enabled(api):
    r = api.get("/api/auth/google/config")
    assert r.status_code == 200 and r.json()["enabled"] is True


def test_new_google_user_is_a_verified_builder(api, db):
    r = api.post("/api/auth/google", json={"credential": "g-111|new.person@gmail.com|yes"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["user"]["role"] == "student" and body["user"]["email"] == "new.person@gmail.com"
    me = api.get("/api/auth/me", headers=auth(body["access_token"]))
    assert me.status_code == 200, me.text
    row = db.users.find_one({"email": "new.person@gmail.com"})
    assert row["email_verified"] is True and row["google_sub"] == "g-111" and "password" not in row
    # Signing in again finds the same account
    again = api.post("/api/auth/google", json={"credential": "g-111|new.person@gmail.com|yes"})
    assert again.json()["user"]["user_id"] == body["user"]["user_id"]
    assert db.users.count_documents({"email": "new.person@gmail.com"}) == 1


def test_existing_password_account_gets_linked(api, db):
    acct = new_account(api, db, "recruiter", full_name="Linked Recruiter", institution_name="Link Co")
    r = api.post("/api/auth/google", json={"credential": f"g-222|{acct['email']}|yes"})
    assert r.status_code == 200, r.text
    assert r.json()["user"]["user_id"] == acct["user"]["user_id"]
    assert r.json()["user"]["role"] == "recruiter"
    assert db.users.find_one({"email": acct["email"]})["google_sub"] == "g-222"


def test_unverified_or_mismatched_google_accounts_are_refused(api, db):
    assert api.post("/api/auth/google", json={"credential": "g-333|x@gmail.com|no"}).status_code == 401
    api.post("/api/auth/google", json={"credential": "g-444|owner@gmail.com|yes"})
    clash = api.post("/api/auth/google", json={"credential": "g-999|owner@gmail.com|yes"})
    assert clash.status_code == 409
    assert api.post("/api/auth/google", json={}).status_code == 400


def test_google_only_account_gets_a_clear_password_message(api):
    api.post("/api/auth/google", json={"credential": "g-555|gonly@gmail.com|yes"})
    r = api.post("/api/auth/login", json={"email": "gonly@gmail.com", "password": "Whatever#123"})
    assert r.status_code == 401 and "Google" in r.json()["detail"]


def test_disabled_without_client_id(api, monkeypatch):
    monkeypatch.delenv("GOOGLE_CLIENT_ID", raising=False)
    assert api.get("/api/auth/google/config").json()["enabled"] is False
    assert api.post("/api/auth/google", json={"credential": "g-1|a@b.co|yes"}).status_code == 503
