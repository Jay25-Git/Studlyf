"""Step 12: organizer dashboard numbers, team/judge emails, and honest email results."""
import os
import sys

import pytest

from conftest import auth, new_account


@pytest.fixture
def outbox(monkeypatch):
    """Every email the API tries to send. Needs the in-process API (pytest -p mockmongo)."""
    if "main" not in sys.modules:
        pytest.skip("needs the in-process API")
    import notification_service
    from services import email_service
    sent = []

    async def capture(to_email, subject, body_html):
        sent.append({"to": to_email, "subject": subject, "html": body_html})
        return True

    monkeypatch.setattr(email_service, "send_notification_email", capture)
    monkeypatch.setattr(notification_service, "send_notification_email", capture)
    return sent


@pytest.fixture
def email_off(monkeypatch):
    """EMAIL_MODE=console as on a server with no mail provider: nothing is delivered."""
    if "main" not in sys.modules:
        pytest.skip("needs the in-process API")
    monkeypatch.setitem(os.environ, "EMAIL_CONSOLE_COUNTS_AS_SENT", "0")


def test_summary_works_before_anything_is_scored(api, db, flow):
    org = new_account(api, db, "institution", institution_name="Unscored College")
    inst = org["user"]["institution_id"]
    event = db.events.insert_one({"institution_id": inst, "title": "No scores yet"}).inserted_id
    row = db.leaderboard.insert_one({"event_id": event, "total_score": None}).inserted_id
    try:
        r = api.get(f"/api/v1/institution/summary/{inst}", headers=auth(org["token"]))
        assert r.status_code == 200, r.text
        assert r.json()["average_score"] == 0
    finally:
        db.leaderboard.delete_one({"_id": row})
        db.events.delete_one({"_id": event})


def test_event_list_counts_each_person_once(api, db, flow):
    h = auth(flow["organizer"]["token"])
    inst = flow["organizer"]["user"]["institution_id"]
    people = api.get(f"/api/v1/institution/events/{flow['event_id']}/participants", headers=h).json()
    assert isinstance(people, list) and people  # the Pipeline tab reads this array
    full = api.get(f"/api/v1/institution/events/{inst}", headers=h).json()
    summary = api.get(f"/api/v1/institution/events/{inst}/summary", headers=h).json()["items"]
    count = {e["_id"]: e["participant_count"] for e in full}[flow["event_id"]]
    assert count == {e["_id"]: e["participant_count"] for e in summary}[flow["event_id"]]
    assert count <= len(people)


def test_team_email_reaches_members_and_escapes_html(api, flow, outbox):
    url = f"/api/v1/institution/events/{flow['event_id']}/teams/{flow['team_id']}/notify"
    r = api.post(url, json={"message": "Room 4 <b>now</b>"}, headers=auth(flow["organizer"]["token"]))
    assert r.status_code == 200, r.text
    assert r.json()["sent_to"] and len(outbox) == len(r.json()["sent_to"])
    assert "Room 4 &lt;b&gt;now&lt;/b&gt;" in outbox[0]["html"]


def test_only_the_owner_can_email_a_team(api, flow, outbox):
    url = f"/api/v1/institution/events/{flow['event_id']}/teams/{flow['team_id']}/notify"
    for who in ("rival", "builder"):
        assert api.post(url, json={"message": "spam"}, headers=auth(flow[who]["token"])).status_code == 403
    assert not outbox


def test_judge_reminders_go_once_per_judge(api, flow, outbox):
    ids = list(flow["submissions"].values())
    r = api.post("/api/judges/remind", json={"submission_ids": ids}, headers=auth(flow["organizer"]["token"]))
    assert r.status_code == 200, r.text
    assert r.json()["sent"] == len(outbox) >= 1
    assert len({m["to"] for m in outbox}) == len(outbox)
    outbox.clear()
    assert api.post("/api/judges/remind", json={"submission_ids": ids}, headers=auth(flow["rival"]["token"])).status_code == 403
    assert not outbox


def test_email_off_is_reported_not_hidden(api, flow, email_off):
    url = f"/api/v1/institution/events/{flow['event_id']}/teams/{flow['team_id']}/notify"
    r = api.post(url, json={"message": "hello"}, headers=auth(flow["organizer"]["token"]))
    assert r.json()["sent_to"] == [] and r.json()["failed"] > 0
    assert api.post("/api/auth/forgot-password", json={"email": flow["organizer"]["email"]}).status_code == 503
