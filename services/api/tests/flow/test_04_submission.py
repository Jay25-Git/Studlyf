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
