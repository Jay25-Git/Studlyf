"""Step 4: a builder submits a project (repo, demo, description) before the deadline; late submissions are blocked."""
import base64

from conftest import auth, new_account
from test_03_registration_teams import apply

PROJECT = {"repo": "https://github.com/flow/alpha", "demo": "https://alpha.flow.dev", "description": "Alpha does a thing."}
DECK = b"%PDF-1.4 Team Alpha pitch deck"
DECK_DATA_URL = "data:application/pdf;base64," + base64.b64encode(DECK).decode()


def submission_stage_id(api, event_id):
    r = api.get(f"/api/v1/stages/events/{event_id}/stages")
    assert r.status_code == 200, r.text
    body = r.json()
    stages = body.get("stages", body)
    stage = next(s for s in stages if str(s.get("type")).upper() == "SUBMISSION")
    return stage["id"]


def submit(api, builder, event_id, data, team_id=None):
    stage_id = submission_stage_id(api, event_id)
    return api.post(f"/api/v1/stages/events/{event_id}/stages/{stage_id}/submit",
                    json={"data": data, "team_id": team_id}, headers=auth(builder["token"]))


def test_unregistered_builder_cannot_submit(api, db, flow):
    stranger = new_account(api, db, "student")
    r = submit(api, stranger, flow["event_id"], PROJECT)
    assert r.status_code in (403, 404), r.text


def test_required_fields_are_enforced(api, flow):
    r = submit(api, flow["leader"], flow["event_id"], {"repo": PROJECT["repo"]}, flow["team_id"])
    assert r.status_code == 400, r.text


def test_team_submits_project_before_deadline(api, flow):
    r = submit(api, flow["leader"], flow["event_id"], {**PROJECT, "deck": DECK_DATA_URL}, flow["team_id"])
    assert r.status_code == 200, r.text
    flow["team_submission"] = r.json()


def test_solo_builder_submits(api, flow):
    r = submit(api, flow["solo"], flow["event_id"], {**PROJECT, "repo": "https://github.com/flow/solo"})
    assert r.status_code == 200, r.text


def test_resubmission_updates_instead_of_duplicating(api, db, flow):
    r = submit(api, flow["leader"], flow["event_id"], {**PROJECT, "description": "Alpha v2", "deck": DECK_DATA_URL},
               flow["team_id"])
    assert r.status_code == 200, r.text
    rows = list(db.submission_data.find({"event_id": flow["event_id"], "team_id": flow["team_id"],
                                         "stage_id": submission_stage_id(api, flow["event_id"])}))
    assert len(rows) == 1, rows
    assert rows[0]["data"]["description"] == "Alpha v2"


def test_member_cannot_submit_for_another_team(api, flow):
    r = submit(api, flow["solo"], flow["event_id"], PROJECT, flow["team_id"])
    assert r.status_code in (400, 403), r.text
    assert "not a member" in r.json()["detail"].lower()


def test_late_submission_is_blocked(api, db, flow):
    late = new_account(api, db, "student")
    assert apply(api, late, flow["closed_event_id"], team_action="INDIVIDUAL", team_payload="solo").status_code == 200
    r = submit(api, late, flow["closed_event_id"], PROJECT)
    assert r.status_code == 403, r.text
    assert "ended" in r.json()["detail"].lower()


def fresh_organizer(api, db):
    """A separate organizer: the free Basic plan allows only 2 live listings per organizer."""
    import uuid
    return new_account(api, db, "institution", institution_name=f"Fresh Org {uuid.uuid4().hex[:6]}")


def test_submitting_to_a_freshly_created_hackathon(api, db, flow):
    """Stages created by the organizer form had no ids, so every submission failed with
    'Stage not found' until something else happened to assign them."""
    from datetime import datetime, timedelta, timezone
    from test_02_organizer_hackathon import hackathon_form
    r = api.post("/api/v1/institution/events/create-professional",
                 files=hackathon_form((org := fresh_organizer(api, db))["user"]["institution_id"], title="Fresh Hack",
                                      submission_ends=datetime.now(timezone.utc) + timedelta(days=1), auto_approve=True),
                 headers=auth(org["token"]))
    assert r.status_code == 200, r.text
    body = r.json()
    event_id = body.get("id") or body.get("event_id") or body.get("_id")
    stored = db.events.find_one({"_id": __import__("bson").ObjectId(event_id)})
    assert all(s.get("id") for s in stored["stages"]), stored["stages"]
    builder = new_account(api, db, "student")
    assert apply(api, builder, event_id, team_action="INDIVIDUAL", team_payload="solo").status_code == 200
    r = submit(api, builder, event_id, PROJECT)
    assert r.status_code == 200, r.text


def test_events_saved_without_stage_ids_still_accept_submissions(api, db, flow):
    """Older events in the database have id-less stages; the listed stage_<n> id must work."""
    from datetime import datetime, timedelta, timezone
    from test_02_organizer_hackathon import hackathon_form
    r = api.post("/api/v1/institution/events/create-professional",
                 files=hackathon_form((org := fresh_organizer(api, db))["user"]["institution_id"], title="Legacy Hack",
                                      submission_ends=datetime.now(timezone.utc) + timedelta(days=1), auto_approve=True),
                 headers=auth(org["token"]))
    assert r.status_code == 200, r.text
    body = r.json()
    event_id = body.get("id") or body.get("event_id") or body.get("_id")
    db.events.update_one({"_id": __import__("bson").ObjectId(event_id)}, {"$unset": {"stages.0.id": "", "stages.1.id": ""}})
    builder = new_account(api, db, "student")
    assert apply(api, builder, event_id, team_action="INDIVIDUAL", team_payload="solo").status_code == 200
    assert submission_stage_id(api, event_id) == "stage_1"
    r = submit(api, builder, event_id, PROJECT)
    assert r.status_code == 200, r.text
