"""Step 2: an organizer account creates a hackathon with stages, team limits, a deadline and a weighted rubric."""
import json
import uuid
from datetime import datetime, timedelta, timezone

from conftest import auth, new_account, unique_email

INSTITUTION = f"Flow Institute of Tech {uuid.uuid4().hex[:6]}"

RUBRIC = [
    {"name": "Innovation", "max_points": 40},
    {"name": "Execution", "max_points": 40},
    {"name": "Presentation", "max_points": 20},
]


def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat()


def hackathon_form(institution_id: str, *, title: str, submission_ends: datetime, auto_approve: bool = False) -> dict:
    """The multipart fields PostOpportunityModal sends (only the ones the flow depends on)."""
    now = datetime.now(timezone.utc)
    stages = [
        {"name": "Registration", "type": "REGISTRATION", "startDate": iso(now - timedelta(hours=1)),
         "endDate": iso(now + timedelta(days=2)), "description": "Sign up", "mode": "online",
         "auto_approve": auto_approve},
        {"name": "Project Submission", "type": "SUBMISSION", "startDate": iso(now - timedelta(hours=1)),
         "endDate": iso(submission_ends), "description": "Ship it", "mode": "online",
         "config": {"fields": [
             {"id": "repo", "label": "Repository link", "type": "url", "required": True},
             {"id": "demo", "label": "Demo link", "type": "url", "required": True},
             {"id": "description", "label": "Project description", "type": "textarea", "required": True},
             {"id": "deck", "label": "Pitch deck (PDF)", "type": "file", "required": False,
              "acceptTypes": ["application/pdf", ".pdf"]},
         ]}},
    ]
    fields = {
        "title": title,
        "opportunityType": "Hackathon",
        "description": "A flow-test hackathon.",
        "organisation": "Flow Institute",
        "institution_id": institution_id,
        "status": "LIVE",
        "participationType": "both",
        "minTeamSize": "1",
        "maxTeamSize": "3",
        "registrationStartDate": iso(now),
        "registrationDeadline": iso(now + timedelta(days=2)),
        "start_date": iso(now),
        "end_date": iso(now + timedelta(days=3)),
        "stages": json.dumps(stages),
    }
    return {k: (None, v) for k, v in fields.items()}


def create_hackathon(api, organizer, *, title, submission_ends, auto_approve=False):
    r = api.post(
        "/api/v1/institution/events/create-professional",
        files=hackathon_form(organizer["user"]["institution_id"], title=title, submission_ends=submission_ends,
                             auto_approve=auto_approve),
        headers=auth(organizer["token"]),
    )
    assert r.status_code == 200, r.text
    body = r.json()
    event_id = body.get("id") or body.get("event_id") or body.get("_id")
    assert event_id, body
    r = api.post(f"/api/v1/institution/events/{event_id}/criteria", json={"criteria": RUBRIC}, headers=auth(organizer["token"]))
    assert r.status_code == 200, r.text
    return event_id


def test_organizer_signs_up_with_own_institution(api, db, flow):
    org = new_account(api, db, "institution", full_name="Ola Organizer", institution_name=INSTITUTION)
    assert org["user"]["role"] == "institution"
    assert org["user"]["institution_id"]
    flow["organizer"] = org


def test_cannot_join_an_existing_institution_by_typing_its_name(api):
    r = api.post("/api/auth/signup", json={
        "email": unique_email("intruder"), "password": "Flow#Test2026", "full_name": "Intruder",
        "role": "institution", "institution_name": INSTITUTION.lower(),
    })
    assert r.status_code == 400, r.text


def test_builder_cannot_create_a_hackathon(api, flow):
    r = api.post(
        "/api/v1/institution/events/create-professional",
        files=hackathon_form(flow["organizer"]["user"]["institution_id"], title="Nope", submission_ends=datetime.now(timezone.utc) + timedelta(days=1)),
        headers=auth(flow["builder"]["token"]),
    )
    assert r.status_code == 403, r.text


def test_organizer_creates_hackathon_with_rubric(api, flow):
    now = datetime.now(timezone.utc)
    flow["event_id"] = create_hackathon(api, flow["organizer"], title="Flow Hack 2026", submission_ends=now + timedelta(days=1))
    # A second hackathon whose submission window has already closed, to prove late submissions are blocked
    flow["closed_event_id"] = create_hackathon(api, flow["organizer"], title="Closed Hack",
                                              submission_ends=now - timedelta(minutes=5), auto_approve=True)

    r = api.get(f"/api/v1/institution/events/{flow['event_id']}/details", headers=auth(flow["organizer"]["token"]))
    assert r.status_code == 200, r.text
    event = r.json().get("event", r.json())
    assert [s["type"] for s in event["stages"]] == ["REGISTRATION", "SUBMISSION"]
    assert int(event["maxTeamSize"]) == 3
    assert [c["name"] for c in event["judging_criteria"]] == [c["name"] for c in RUBRIC]


def test_other_organizer_cannot_edit_the_rubric(api, db, flow):
    flow["rival"] = rival = new_account(api, db, "institution", institution_name=f"Rival University {uuid.uuid4().hex[:6]}")
    r = api.post(f"/api/v1/institution/events/{flow['event_id']}/criteria", json={"criteria": []}, headers=auth(rival["token"]))
    assert r.status_code == 403, r.text


def test_hackathon_is_publicly_listed(api, flow):
    r = api.get(f"/api/v1/hackathons/events/{flow['event_id']}/portal")
    assert r.status_code in (200, 401), r.text  # portal may require login; the event must exist either way
    r = api.get(f"/api/v1/events/{flow['event_id']}/stages")
    assert r.status_code == 200, r.text
    assert r.json()["total_stages"] == 2
