"""Event-day load test: builders log in, register for the hackathon and submit a project.

1. Seed a test/staging database (never production):
       python scripts/loadtest/seed.py --api https://staging-api.example.com --users 1000
2. Run headless, e.g. 1,000 builders arriving over ~2 minutes for 10 minutes:
       locust -f scripts/loadtest/locustfile.py --headless -u 1000 -r 8 -t 10m \
              --host https://staging-api.example.com --csv scripts/loadtest/result
   or open the web UI with:  locust -f scripts/loadtest/locustfile.py --host ...
3. Clean up:  python scripts/loadtest/seed.py --cleanup

Each simulated builder logs in once, registers (solo), then keeps refreshing the hackathon page
and re-submitting their project now and then, which is roughly what the last hour before the
deadline looks like. Watch the p95 of "register" and "submit", and the failure count.
"""
from __future__ import annotations

import csv
import itertools
import json
import threading
from pathlib import Path

from locust import HttpUser, between, events, task

HERE = Path(__file__).resolve().parent
EVENT = json.loads((HERE / "event.json").read_text())
EVENT_ID = EVENT["event_id"]
with open(HERE / "users.csv", newline="") as fh:
    CREDENTIALS = list(csv.DictReader(fh))
_next = itertools.cycle(CREDENTIALS)
_lock = threading.Lock()
STAGE_ID = {"value": None}


@events.test_start.add_listener
def _check(environment, **_):
    if not CREDENTIALS:
        raise RuntimeError("users.csv is empty: run seed.py first")


class Builder(HttpUser):
    wait_time = between(2, 6)

    def on_start(self):
        with _lock:
            cred = next(_next)
        self.email = cred["email"]
        r = self.client.post("/api/auth/login", json=cred, name="login")
        r.raise_for_status()
        self.client.cookies.clear()
        self.headers = {"Authorization": f"Bearer {r.json()['access_token']}"}
        body = {"profile_data": {"full_name": "Load Builder", "email": self.email, "phone": "9000000000",
                                 "college": "Load College", "graduation_year": "2027"},
                "custom_answers": {}, "team_action": "INDIVIDUAL", "team_payload": "solo"}
        with self.client.post(f"/api/v1/registration/events/{EVENT_ID}/apply", json=body, headers=self.headers,
                              name="register", catch_response=True) as resp:
            if resp.status_code != 200:
                resp.failure(f"register {resp.status_code}: {resp.text[:200]}")
        if STAGE_ID["value"] is None:
            stages = self.client.get(f"/api/v1/stages/events/{EVENT_ID}/stages", name="stages").json()
            stages = stages.get("stages", stages) if isinstance(stages, dict) else stages
            STAGE_ID["value"] = next(s["id"] for s in stages if str(s.get("type")).upper() == "SUBMISSION")
        self.submit()

    @task(5)
    def view_hackathon(self):
        self.client.get(f"/api/v1/stages/events/{EVENT_ID}/progress", headers=self.headers, name="progress")

    @task(2)
    def my_team(self):
        self.client.get("/api/teams/me", params={"event_id": EVENT_ID}, headers=self.headers, name="team")

    @task(1)
    def submit(self):
        data = {"repo": "https://github.com/load/test", "demo": "https://demo.example.com",
                "description": f"Project by {self.email}"}
        with self.client.post(f"/api/v1/stages/events/{EVENT_ID}/stages/{STAGE_ID['value']}/submit",
                              json={"data": data}, headers=self.headers, name="submit", catch_response=True) as resp:
            if resp.status_code != 200:
                resp.failure(f"submit {resp.status_code}: {resp.text[:200]}")
