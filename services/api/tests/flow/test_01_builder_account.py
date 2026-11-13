"""Step 1: a builder signs up, verifies their email, logs in and fills their profile."""
from conftest import PASSWORD, auth, login, signup, unique_email, verify


def test_signup_rejects_weak_password_and_privileged_roles(api):
    weak = api.post("/api/auth/signup", json={"email": unique_email("weak"), "password": "short", "full_name": "W", "role": "student"})
    assert weak.status_code == 400
    admin = api.post("/api/auth/signup", json={"email": unique_email("adm"), "password": PASSWORD, "full_name": "A", "role": "admin"})
    assert admin.status_code == 400


def test_duplicate_email_is_rejected(api):
    info = signup(api, "student")
    again = api.post("/api/auth/signup", json={"email": info["email"].upper(), "password": PASSWORD, "full_name": "Dup", "role": "student"})
    assert again.status_code == 400


def test_login_requires_verified_email(api, db, flow):
    info = signup(api, "student", full_name="Asha Builder", college_name="Flow College", graduation_year="2027")
    blocked = api.post("/api/auth/login", json={"email": info["email"], "password": PASSWORD})
    assert blocked.status_code == 403
    assert "verify your email" in blocked.json()["detail"].lower()

    verify(api, db, info["email"])
    session = login(api, info["email"])
    assert session["user"]["role"] == "student"
    flow["builder"] = {**session, "email": info["email"]}


def test_wrong_password_is_rejected(api, flow):
    r = api.post("/api/auth/login", json={"email": flow["builder"]["email"], "password": "Wrong#Pass1"})
    assert r.status_code == 401


def test_me_returns_the_logged_in_user(api, flow):
    r = api.get("/api/auth/me", headers=auth(flow["builder"]["token"]))
    assert r.status_code == 200, r.text
    assert r.json().get("email", r.json().get("user", {}).get("email")) == flow["builder"]["email"]


def test_builder_fills_profile(api, flow):
    uid = flow["builder"]["user"]["user_id"]
    profile = {
        "full_name": "Asha Builder",
        "bio": "I ship things.",
        "college": "Flow College",
        "skills": ["Python", "React"],
        "github": "https://github.com/asha-builder",
    }
    r = api.post(f"/api/user/{uid}/update-profile", json=profile, headers=auth(flow["builder"]["token"]))
    assert r.status_code == 200, r.text

    got = api.get(f"/api/user/{uid}/profile", headers=auth(flow["builder"]["token"]))
    assert got.status_code == 200, got.text
    body = got.json()
    data = body.get("profile", body)
    assert data.get("bio") == "I ship things."


def test_profile_write_needs_own_token(api, db, flow):
    uid = flow["builder"]["user"]["user_id"]
    assert api.post(f"/api/user/{uid}/update-profile", json={"bio": "x"}).status_code == 401
    other = signup(api, "student")
    verify(api, db, other["email"])
    other_session = login(api, other["email"])
    r = api.post(f"/api/user/{uid}/update-profile", json={"bio": "hijack"}, headers=auth(other_session["token"]))
    assert r.status_code == 403
