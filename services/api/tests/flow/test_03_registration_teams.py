"""Step 3: builders register for the hackathon solo and as a team; team limits are enforced."""
from concurrent.futures import ThreadPoolExecutor

import pytest

from conftest import auth, new_account

MAX_TEAM = 3  # the hackathon from step 2 allows teams of 1..3


def apply(api, builder, event_id, **team):
    body = {
        "profile_data": {"full_name": builder["user"].get("full_name") or "Flow Builder", "email": builder["email"],
                         "phone": "9876543210", "college": "Flow College", "graduation_year": "2027"},
        "custom_answers": {},
        **team,
    }
    return api.post(f"/api/v1/registration/events/{event_id}/apply", json=body, headers=auth(builder["token"]))


def my_team(api, builder, event_id):
    r = api.get("/api/teams/me", params={"event_id": event_id}, headers=auth(builder["token"]))
    assert r.status_code == 200, r.text
    body = r.json()
    return body.get("team", body) if body else None


@pytest.fixture(scope="module")
def builders(api, db):
    return [new_account(api, db, "student", full_name=f"Builder {i}") for i in range(6)]


def test_solo_registration(api, flow, builders):
    solo = builders[0]
    r = apply(api, solo, flow["event_id"], team_action="INDIVIDUAL", team_payload="solo")
    assert r.status_code == 200, r.text
    assert r.json()["reg_status"] == "REGISTERED"
    flow["solo"] = solo


def test_registration_is_idempotent(api, flow):
    r = apply(api, flow["solo"], flow["event_id"])
    assert r.status_code == 200, r.text
    rows = api.get(f"/api/v1/registration/events/{flow['event_id']}/roster", headers=auth(flow["organizer"]["token"]))
    assert rows.status_code == 200, rows.text


def test_leader_creates_team_and_gets_invite_code(api, flow, builders):
    leader = builders[1]
    r = apply(api, leader, flow["event_id"], team_action="CREATE", team_payload="Team Alpha")
    assert r.status_code == 200, r.text
    code = r.json().get("team_invite_code")
    assert code, r.json()
    flow["leader"], flow["invite_code"] = leader, code
    team = my_team(api, leader, flow["event_id"])
    flow["team_id"] = str(team.get("_id") or team.get("team_id"))


def test_members_join_with_invite_code_until_full(api, flow, builders):
    for member in builders[2:4]:
        r = apply(api, member, flow["event_id"], team_action="JOIN", team_payload=flow["invite_code"])
        assert r.status_code == 200, r.text
        assert not r.json().get("team_error"), r.json()
    flow["members"] = builders[2:4]
    team = my_team(api, flow["leader"], flow["event_id"])
    assert len(team["members"]) == MAX_TEAM


def test_full_team_rejects_another_member(api, flow, builders):
    late = builders[4]
    r = apply(api, late, flow["event_id"], team_action="JOIN", team_payload=flow["invite_code"])
    assert r.status_code == 200, r.text  # registration itself succeeds ...
    assert r.json().get("team_error"), r.json()  # ... but the builder is told the team is full
    r = api.post("/api/teams/join-by-invite", json={"code": flow["invite_code"]}, headers=auth(late["token"]))
    assert r.status_code == 400, r.text
    team = my_team(api, flow["leader"], flow["event_id"])
    assert len(team["members"]) == MAX_TEAM


def test_only_team_members_can_invite(api, flow, builders):
    outsider = builders[5]
    r = api.post("/api/teams/send-invite", json={"team_id": flow["team_id"], "invite_email": "x@flowtest.studlyf.dev",
                                                  "event_id": flow["event_id"]}, headers=auth(outsider["token"]))
    assert r.status_code == 403, r.text
    r = api.post(f"/api/v1/stages/teams/{flow['team_id']}/invite", json={}, headers=auth(outsider["token"]))
    assert r.status_code == 403, r.text


def test_cannot_be_in_two_teams(api, flow):
    r = api.post("/api/v1/stages/teams/create", json={"event_id": flow["event_id"], "team_name": "Second"},
                 headers=auth(flow["members"][0]["token"]))
    assert r.status_code == 400, r.text


def test_concurrent_joins_cannot_overfill_a_team(api, db, flow):
    """Two builders race for the last seat: exactly one gets it."""
    leader = new_account(api, db, "student", full_name="Race Leader")
    r = apply(api, leader, flow["event_id"], team_action="CREATE", team_payload="Team Race")
    code = r.json()["team_invite_code"]
    first = new_account(api, db, "student")
    assert apply(api, first, flow["event_id"], team_action="JOIN", team_payload=code).status_code == 200
    racers = [new_account(api, db, "student") for _ in range(4)]
    for racer in racers:
        assert apply(api, racer, flow["event_id"]).status_code == 200  # registered, no team yet

    def join(racer):
        return api.post("/api/teams/join-by-invite", json={"code": code}, headers=auth(racer["token"])).status_code

    with ThreadPoolExecutor(max_workers=4) as pool:
        codes = list(pool.map(join, racers))
    assert codes.count(200) == 1, codes
    team = my_team(api, leader, flow["event_id"])
    assert len(team["members"]) == MAX_TEAM


def set_status(api, organizer, event_id, registration_id, status):
    return api.patch(f"/api/v1/registration/events/{event_id}/participants/{registration_id}/status",
                     json={"status_update": status}, headers=auth(organizer["token"]))


def test_rival_organizer_cannot_approve(api, db, flow):
    reg = db.registrations.find_one({"event_id": flow["event_id"]})
    r = set_status(api, flow["rival"], flow["event_id"], str(reg["_id"]), "APPROVED")
    assert r.status_code == 403, r.text


def test_rejected_builder_stays_rejected_after_reregistering(api, db, flow, builders):
    dropout = builders[5]
    assert apply(api, dropout, flow["event_id"]).status_code == 200
    reg = db.registrations.find_one({"event_id": flow["event_id"], "user_id": dropout["user"]["user_id"]})
    assert set_status(api, flow["organizer"], flow["event_id"], str(reg["_id"]), "REJECTED").status_code == 200
    assert apply(api, dropout, flow["event_id"]).status_code == 200
    assert db.participants.find_one({"event_id": flow["event_id"], "user_id": dropout["user"]["user_id"]})["status"] == "rejected"


def test_organizer_approves_pending_registrations(api, db, flow):
    pending = list(db.registrations.find({"event_id": flow["event_id"], "status": "PENDING_APPROVAL"}))
    assert pending
    for reg in pending:
        r = set_status(api, flow["organizer"], flow["event_id"], str(reg["_id"]), "APPROVED")
        assert r.status_code == 200, r.text
    leader = db.participants.find_one({"event_id": flow["event_id"], "user_id": flow["leader"]["user"]["user_id"]})
    assert leader["status"] == "registered"


def test_emailed_invite_code_works_for_a_new_registration(api, db, flow):
    """Codes from 'Email invite' must work in the registration JOIN path too (it matches upper-cased)."""
    leader = new_account(api, db, "student", full_name="Mail Leader")
    r = apply(api, leader, flow["event_id"], team_action="CREATE", team_payload="Team Mail")
    team_id = r.json()["team_id"]
    r = api.post("/api/teams/send-invite", json={"team_id": team_id, "invite_email": "mate@flowtest.studlyf.dev",
                                                  "event_id": flow["event_id"]}, headers=auth(leader["token"]))
    assert r.status_code == 200, r.text
    code = r.json()["invite_code"]
    newcomer = new_account(api, db, "student")
    r = apply(api, newcomer, flow["event_id"], team_action="JOIN", team_payload=code)
    assert r.status_code == 200 and not r.json().get("team_error"), r.json()
    assert r.json()["team_id"] == team_id
