"""Seed a realistic demo hackathon for reviewing the /#/h screens.

    .venv/Scripts/python scripts/seed_demo.py [--api http://127.0.0.1:8000]

Creates (or reuses) a demo organizer, a judge and 8 builders, a hackathon with three teams and a solo
builder, some approvals pending, three submissions, two of them scored. Results are left unpublished
so every organizer/judge screen has something to show. Accounts and the share link are written to
services/api/demo-accounts.local.md (git-ignored). Refuses to run unless DB_NAME looks like a
dev/test/staging database.
"""
from __future__ import annotations

import argparse
import json
import os
import secrets
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
from dotenv import dotenv_values
from pymongo import MongoClient

API_DIR = Path(__file__).resolve().parents[1]
OUT = API_DIR / "demo-accounts.local.md"
DOMAIN = "demo.studlyf.dev"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default="http://127.0.0.1:8000")
    args = ap.parse_args()
    env = {**dotenv_values(API_DIR / ".env"), **os.environ}
    db_name = env.get("DB_NAME", "studlyf")
    if not any(k in db_name.lower() for k in ("dev", "test", "staging", "demo")):
        sys.exit(f"Refusing to seed DB_NAME={db_name!r}")
    db = MongoClient(env["MONGO_URL"])[db_name]
    api = httpx.Client(base_url=args.api, timeout=60)

    password = None
    if OUT.exists():
        for line in OUT.read_text(encoding="utf-8").splitlines():
            if line.startswith("Password: "):
                password = line.split("`")[1]
    password = password or f"Demo#{secrets.token_hex(3)}A1"
    # Save the password first, so a failed run can be resumed with the same accounts
    OUT.write_text(f"# Demo accounts (local dev database only, never commit)\n\nPassword: `{password}`\n", encoding="utf-8")

    def account(email, role, full_name, **extra):
        r = api.post("/api/auth/login", json={"email": email, "password": password})
        if r.status_code != 200:
            body = {"email": email, "password": password, "full_name": full_name, "role": role, **extra}
            s = api.post("/api/auth/signup", json=body)
            if s.status_code != 200 and "already exists" not in s.text:
                sys.exit(f"signup {email}: {s.text}")
            db.users.update_one({"email": email}, {"$set": {"email_verified": True}})
            r = api.post("/api/auth/login", json={"email": email, "password": password})
            r.raise_for_status()
        api.cookies.clear()
        b = r.json()
        return {"token": b["access_token"], "user": b["user"], "email": email}

    H = lambda a: {"Authorization": f"Bearer {a['token']}"}
    org = account(f"organizer@{DOMAIN}", "institution", "Ananya Iyer", institution_name="Demo Institute of Technology")
    judge = account(f"judge@{DOMAIN}", "judge", "Dr. Meera Rao")
    people = ["Arjun Mehta", "Priya Nair", "Rohan Das", "Kavya Reddy", "Ishaan Gupta", "Sneha Pillai", "Vikram Singh", "Zara Khan"]
    builders = [account(f"builder{i + 1}@{DOMAIN}", "student", n, college_name=c)
                for i, (n, c) in enumerate(zip(people, ["IIT Madras", "IIT Madras", "IIT Madras", "BITS Pilani", "BITS Pilani", "NIT Trichy", "NIT Trichy", "VIT Vellore"]))]

    now = datetime.now(timezone.utc)
    iso = lambda d: d.isoformat()
    fields = [
        {"id": "project_title", "label": "Project name", "type": "text", "required": True},
        {"id": "repo", "label": "Repository link", "type": "url", "required": True},
        {"id": "demo", "label": "Demo link", "type": "url", "required": True},
        {"id": "description", "label": "What you built", "type": "textarea", "required": True},
        {"id": "deck", "label": "Pitch deck (PDF)", "type": "file", "required": False, "acceptTypes": ["application/pdf", ".pdf"]},
    ]
    stages = [
        {"name": "Registration", "type": "REGISTRATION", "startDate": iso(now - timedelta(days=1)), "endDate": iso(now + timedelta(days=5)), "auto_approve": False},
        {"name": "Project Submission", "type": "SUBMISSION", "startDate": iso(now - timedelta(days=1)), "endDate": iso(now + timedelta(days=6, hours=3)), "config": {"fields": fields}},
    ]
    form = {"title": "Code for Campus 2026", "opportunityType": "Hackathon", "organisation": "Demo Institute of Technology",
            "description": "Build something your campus will actually use.\n48 hours, teams of up to 3. Top three teams win internships with our partners.",
            "institution_id": org["user"]["institution_id"], "status": "LIVE", "participationType": "both", "minTeamSize": "1", "maxTeamSize": "3",
            "registrationStartDate": iso(now), "registrationDeadline": iso(now + timedelta(days=5)),
            "start_date": iso(now - timedelta(days=1)), "end_date": iso(now + timedelta(days=6, hours=3)), "stages": json.dumps(stages)}
    r = api.post("/api/v1/institution/events/create-professional", files={k: (None, v) for k, v in form.items()}, headers=H(org))
    if r.status_code != 200:
        sys.exit(f"create hackathon: {r.text}")
    eid = r.json().get("id") or r.json().get("event_id") or r.json().get("_id")
    api.post(f"/api/v1/institution/events/{eid}/criteria", headers=H(org), json={"criteria": [
        {"name": "Impact", "max_points": 35}, {"name": "Execution", "max_points": 40}, {"name": "Presentation", "max_points": 25}]})

    def apply(b, **team):
        body = {"profile_data": {"full_name": b["user"]["full_name"], "email": b["email"], "phone": "98765" + secrets.token_hex(2)[:5].replace("a", "1"),
                                 "college": b["user"].get("college_name") or "", "graduation_year": "2027"}, "custom_answers": {}, **team}
        res = api.post(f"/api/v1/registration/events/{eid}/apply", json=body, headers=H(b))
        res.raise_for_status()
        return res.json()

    teams = {}
    for name, members in (("Chai Coders", builders[0:3]), ("Night Owls", builders[3:5]), ("Byte Me", builders[5:7])):
        code = apply(members[0], team_action="CREATE", team_payload=name)["team_invite_code"]
        for m in members[1:]:
            apply(m, team_action="JOIN", team_payload=code)
        teams[name] = members
    apply(builders[7], team_action="INDIVIDUAL", team_payload="solo")

    pending_email = builders[2]["email"]  # leave one teammate pending so the approval screen has work
    for reg in db.registrations.find({"event_id": eid}):
        if reg.get("profile_snapshot", {}).get("email") != pending_email:
            api.patch(f"/api/v1/registration/events/{eid}/participants/{reg['_id']}/status", json={"status_update": "APPROVED"}, headers=H(org))

    sid = next(s["id"] for s in api.get(f"/api/v1/stages/events/{eid}/stages").json()["stages"] if s["type"] == "SUBMISSION")
    projects = [
        (teams["Night Owls"][0], "LateBus", "https://github.com/night-owls/latebus", "https://latebus.demo.dev", "Crowd-sourced campus shuttle tracker with a 'running late' button for drivers."),
        (teams["Byte Me"][0], "MessMate", "https://github.com/byte-me/messmate", "https://messmate.demo.dev", "Mess menu voting and food-waste tracking for hostels, built on WhatsApp."),
        (builders[7], "LabSlot", "https://github.com/zara-k/labslot", "https://labslot.demo.dev", "Book lab equipment by the hour; QR check-in frees no-show slots automatically."),
    ]
    for b, title, repo, demo, desc in projects:
        tm = api.get("/api/teams/me", params={"event_id": eid}, headers=H(b)).json()
        team_id = (tm.get("team") or {}).get("_id")
        res = api.post(f"/api/v1/stages/events/{eid}/stages/{sid}/submit", headers=H(b),
                       json={"data": {"project_title": title, "repo": repo, "demo": demo, "description": desc}, "team_id": team_id})
        res.raise_for_status()

    api.post(f"/api/v1/institution/events/{eid}/judges", headers=H(org), json={"name": "Dr. Meera Rao", "email": judge["email"]})
    api.post("/api/v1/institution/judge/respond-invitation", headers=H(judge), json={"event_id": eid, "accept": True})
    jrec = next(j for j in api.get("/api/judges", headers=H(org)).json() if j.get("email") == judge["email"] and str(j.get("event_id")) == eid)
    subs = [s["_id"] for s in api.get(f"/api/v1/stages/events/{eid}/submissions", headers=H(org)).json()["submissions"]
            if str(s.get("stage_type", "")).upper() == "SUBMISSION"]
    api.post("/api/judges/assign", headers=H(org), json={"judge_id": str(jrec["_id"]), "submission_ids": subs}).raise_for_status()
    for sub_id, pts in zip(subs[:2], ({"Impact": 30, "Execution": 33, "Presentation": 21}, {"Impact": 26, "Execution": 35, "Presentation": 18})):
        api.post("/api/v1/institution/judge/score", headers=H(judge), json={"submission_id": sub_id, "event_id": eid, "scores": pts,
                                                                          "comments": "Clear problem, working demo."}).raise_for_status()

    web = "http://localhost:3000/#"
    lines = [
        "# Demo accounts (local dev database only, never commit)", "",
        f"Password: `{password}` (same for every account)", "",
        f"- Organizer: {org['email']}  ->  {web}/h/host/{eid}",
        f"- Judge: {judge['email']}  ->  {web}/h/judge",
        *[f"- Builder {i + 1} ({b['user']['full_name']}): {b['email']}" for i, b in enumerate(builders)],
        "", f"Builder link: {web}/h/{eid}", "",
        "State: Chai Coders registered (one teammate awaiting approval), no submission yet;",
        "Night Owls, Byte Me and Zara (solo) submitted; two of the three scored; results unpublished.",
    ]
    OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Demo hackathon {eid} ready; accounts in {OUT}")


if __name__ == "__main__":
    main()
