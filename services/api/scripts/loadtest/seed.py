"""Seed a load-test hackathon and N verified builder accounts.

    python scripts/loadtest/seed.py --api http://127.0.0.1:8000 --users 1000

Writes scripts/loadtest/users.csv and scripts/loadtest/event.json for locustfile.py.
Builders are inserted straight into MongoDB (already verified, one shared bcrypt hash) so seeding
1,000 accounts takes seconds; the organizer and the hackathon go through the real API.

Safety: refuses to run unless DB_NAME contains "test", "load", "dev" or "staging" (pass --force to
override). Never point this at the production database. Remove the data afterwards with --cleanup.
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
from dotenv import dotenv_values
from pymongo import MongoClient

HERE = Path(__file__).resolve().parent
API_DIR = HERE.parents[1]
sys.path.insert(0, str(API_DIR))
PASSWORD = "Load#Test2026"
TAG = "loadtest"


def settings():
    env = {**dotenv_values(API_DIR / ".env"), **os.environ}
    return env["MONGO_URL"], env.get("DB_NAME", "studlyf")


def iso(dt):
    return dt.astimezone(timezone.utc).isoformat()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default="http://127.0.0.1:8000")
    ap.add_argument("--users", type=int, default=1000)
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--cleanup", action="store_true", help="delete everything this script created")
    args = ap.parse_args()

    mongo_url, db_name = settings()
    if not any(k in db_name.lower() for k in ("test", "load", "dev", "staging")) and not args.force:
        sys.exit(f"Refusing to seed DB_NAME={db_name!r}: use a test/staging database (or --force).")
    db = MongoClient(mongo_url)[db_name]

    if args.cleanup:
        users = [u["user_id"] for u in db.users.find({"load_tag": TAG}, {"user_id": 1})]
        events = [str(e["_id"]) for e in db.events.find({"load_tag": TAG}, {"_id": 1})]
        for col in ("participants", "registrations", "teams", "submission_data", "scores"):
            db[col].delete_many({"$or": [{"user_id": {"$in": users}}, {"event_id": {"$in": events}}]})
        db.opportunities.delete_many({"event_link_id": {"$in": events}})
        db.events.delete_many({"load_tag": TAG})
        db.users.delete_many({"load_tag": TAG})
        db.institutions.delete_many({"load_tag": TAG})
        print(f"Removed {len(users)} load-test users and {len(events)} events from {db_name}")
        return

    from auth_utils import get_password_hash
    hashed = get_password_hash(PASSWORD)
    run = uuid.uuid4().hex[:6]
    now = datetime.now(timezone.utc)

    # Organizer via the real signup, verified directly
    org_email = f"organizer.{run}@loadtest.studlyf.dev"
    with httpx.Client(base_url=args.api, timeout=60) as api:
        r = api.post("/api/auth/signup", json={"email": org_email, "password": PASSWORD, "full_name": "Load Organizer",
                                               "role": "institution", "institution_name": f"Load Test Institute {run}"})
        r.raise_for_status()
        db.users.update_one({"email": org_email}, {"$set": {"email_verified": True, "load_tag": TAG}})
        org = api.post("/api/auth/login", json={"email": org_email, "password": PASSWORD}).json()
        db.institutions.update_one({"institution_id": org["user"]["institution_id"]}, {"$set": {"load_tag": TAG}})
        stages = [
            {"name": "Registration", "type": "REGISTRATION", "startDate": iso(now - timedelta(hours=1)),
             "endDate": iso(now + timedelta(days=3)), "auto_approve": True},
            {"name": "Project Submission", "type": "SUBMISSION", "startDate": iso(now - timedelta(hours=1)),
             "endDate": iso(now + timedelta(days=3)), "config": {"fields": [
                 {"id": "repo", "label": "Repository link", "type": "url", "required": True},
                 {"id": "demo", "label": "Demo link", "type": "url", "required": True},
                 {"id": "description", "label": "Project description", "type": "textarea", "required": True}]}},
        ]
        form = {"title": f"Load Test Hack {run}", "opportunityType": "Hackathon", "institution_id": org["user"]["institution_id"],
                "status": "LIVE", "participationType": "both", "minTeamSize": "1", "maxTeamSize": "4",
                "registrationDeadline": iso(now + timedelta(days=3)), "start_date": iso(now),
                "end_date": iso(now + timedelta(days=4)), "stages": json.dumps(stages)}
        r = api.post("/api/v1/institution/events/create-professional", files={k: (None, v) for k, v in form.items()},
                     headers={"Authorization": f"Bearer {org['access_token']}"})
        r.raise_for_status()
        body = r.json()
        event_id = body.get("id") or body.get("event_id") or body.get("_id")
        db.events.update_one({"_id": __import__("bson").ObjectId(event_id)}, {"$set": {"load_tag": TAG}})

    rows, docs = [], []
    for i in range(args.users):
        email = f"builder{i:05d}.{run}@loadtest.studlyf.dev"
        docs.append({"user_id": str(uuid.uuid4()), "email": email, "password": hashed, "full_name": f"Load Builder {i}",
                     "role": "student", "college_name": "Load College", "graduation_year": "2027",
                     "email_verified": True, "created_at": now.isoformat(), "load_tag": TAG})
        rows.append({"email": email, "password": PASSWORD})
    if docs:
        db.users.insert_many(docs)

    with open(HERE / "users.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=["email", "password"])
        w.writeheader()
        w.writerows(rows)
    (HERE / "event.json").write_text(json.dumps({"event_id": event_id, "api": args.api}, indent=2))
    print(f"Seeded {len(rows)} builders and event {event_id} in {db_name}")


if __name__ == "__main__":
    main()
