"""Step 13: the HR pipeline end to end, from job post to hire, including emails and conversations."""
import pytest

from conftest import auth, new_account
from test_12_hosting_email_fixes import email_off, outbox  # noqa: F401  (fixtures)

STAGES = [("screening", "In review"), ("interview", "Interview"), ("offer", "Offer"), ("hired", "Hired")]


@pytest.fixture(scope="module")
def hr(api, db):
    return new_account(api, db, "recruiter", full_name="Hema HR", institution_name="Pipeline Labs")


@pytest.fixture(scope="module")
def candidates(api, db):
    out = []
    for n in ("One", "Two", "Three"):
        b = new_account(api, db, "student", full_name=f"Candidate {n}", college_name="Flow College", graduation_year="2027")
        assert api.put("/api/v1/me/talent-visibility", json={"hrDiscoverable": True}, headers=auth(b["token"])).status_code == 200
        api.get("/api/v1/proof/me", headers=auth(b["token"]))  # computes the score row HR sees
        out.append(b)
    return out


@pytest.fixture(scope="module")
def job(api, hr, candidates):
    r = api.post("/api/v1/hire/jobs", json={"title": "Backend Intern", "type": "internship", "workplace": "remote",
                                            "description": "Build APIs with us."}, headers=auth(hr["token"]))
    assert r.status_code == 200, r.text
    job_id = r.json()["job"]["job_id"]
    for c in candidates:
        r = api.post(f"/api/v1/jobs/{job_id}/apply", json={"note": "Hi"}, headers=auth(c["token"]))
        assert r.status_code == 200, r.text
    return job_id


def applicants(api, hr, job, **params):
    r = api.get(f"/api/v1/hire/jobs/{job}/applicants", params=params, headers=auth(hr["token"]))
    assert r.status_code == 200, r.text
    return {a["candidate"]["name"]: a for a in r.json()["applicants"]}


def usage(api, hr):
    return api.get("/api/v1/hire/me", headers=auth(hr["token"])).json()["org"]["usage"]


def test_candidate_moves_through_every_stage(api, hr, candidates, job):
    app = applicants(api, hr, job)["Candidate One"]
    for stage, label in STAGES:
        r = api.patch(f"/api/v1/hire/applications/{app['application_id']}", json={"stage": stage}, headers=auth(hr["token"]))
        assert r.status_code == 200, r.text
        mine = api.get("/api/v1/jobs/me/applications", headers=auth(candidates[0]["token"])).json()["applications"]
        assert mine[0]["status"] == label
    assert [h["stage"] for h in applicants(api, hr, job)["Candidate One"]["history"]] == ["applied"] + [s for s, _ in STAGES]
    counts = api.get(f"/api/v1/hire/jobs/{job}", headers=auth(hr["token"])).json()["job"]["stage_counts"]
    assert counts["hired"] == 1 and counts["applied"] == 2
    assert set(applicants(api, hr, job, stage="applied")) == {"Candidate Two", "Candidate Three"}


def test_notes_and_rating_are_saved(api, hr, job):
    app = applicants(api, hr, job)["Candidate Two"]
    r = api.patch(f"/api/v1/hire/applications/{app['application_id']}", json={"rating": 5, "recruiter_notes": "Strong"}, headers=auth(hr["token"]))
    assert r.status_code == 200
    again = applicants(api, hr, job)["Candidate Two"]
    assert again["rating"] == 5 and again["recruiter_notes"] == "Strong"


def test_one_email_per_candidate(api, hr, candidates, job, outbox):
    before = usage(api, hr)["emails"]
    app = applicants(api, hr, job)["Candidate Two"]
    r = api.post(f"/api/v1/hire/applications/{app['application_id']}/email", json={"subject": "Hello", "body": "Hi"}, headers=auth(hr["token"]))
    assert r.status_code == 200 and r.json()["sent"] is True
    assert [m["to"] for m in outbox] == [candidates[1]["email"]]
    assert usage(api, hr)["emails"] == before + 1


def test_bulk_email_covers_only_the_stage(api, hr, candidates, job, outbox):
    r = api.post(f"/api/v1/hire/jobs/{job}/email", json={"stage": "applied", "subject": "Update", "body": "Soon"}, headers=auth(hr["token"]))
    assert r.status_code == 200, r.text
    assert (r.json()["sent"], r.json()["failed"], r.json()["total"]) == (2, 0, 2)
    assert sorted(m["to"] for m in outbox) == sorted(c["email"] for c in candidates[1:])


def test_failed_email_is_reported_and_not_charged(api, hr, job, email_off):
    before = usage(api, hr)["emails"]
    app = applicants(api, hr, job)["Candidate Two"]
    h = auth(hr["token"])
    assert api.post(f"/api/v1/hire/applications/{app['application_id']}/email", json={"subject": "A", "body": "B"}, headers=h).status_code == 502
    assert api.post(f"/api/v1/hire/jobs/{job}/email", json={"stage": "applied", "subject": "A", "body": "B"}, headers=h).status_code == 502
    assert usage(api, hr)["emails"] == before


def test_reach_out_chat_and_contact_sharing(api, hr, candidates, outbox):
    h, c = auth(hr["token"]), candidates[2]
    ch = auth(c["token"])
    r = api.post(f"/api/v1/hire/talent/{c['user']['user_id']}/reach-out", json={"message": "Chat?"}, headers=h)
    assert r.status_code == 200, r.text
    inv = r.json()["invitation_id"]
    assert [m["to"] for m in outbox] == [c["email"]]  # one invitation email, not two
    assert api.post(f"/api/v1/hire/inbox/{inv}/messages", json={"body": "Too early"}, headers=h).status_code == 409
    assert c["email"] not in api.get(f"/api/v1/hire/inbox/{inv}", headers=h).text

    r = api.post(f"/api/v1/me/hr-invitations/{inv}/respond", json={"response": "accept", "share_contact": True}, headers=ch)
    assert r.status_code == 200, r.text
    assert api.post(f"/api/v1/me/hr-invitations/{inv}/messages", json={"body": "Sure!"}, headers=ch).status_code == 200
    assert api.post(f"/api/v1/hire/inbox/{inv}/messages", json={"body": "Great"}, headers=h).status_code == 200
    meeting = {"title": "Intro", "starts_at": "2027-02-01T10:00:00Z", "duration_min": 30, "meeting_url": "https://meet.example.com/x"}
    assert api.post(f"/api/v1/hire/inbox/{inv}/messages", json={"kind": "meeting", "meeting": meeting}, headers=h).status_code == 200
    thread = api.get(f"/api/v1/hire/inbox/{inv}", headers=h).json()
    assert thread["invitation"]["contact"]["email"] == c["email"]
    assert [m["from"] for m in thread["messages"]] == ["builder", "hr", "hr"]


def test_closed_job_stops_applications(api, db, hr, job):
    assert api.patch(f"/api/v1/hire/jobs/{job}", json={"status": "closed"}, headers=auth(hr["token"])).status_code == 200
    late = new_account(api, db, "student", full_name="Late")
    assert api.post(f"/api/v1/jobs/{job}/apply", json={}, headers=auth(late["token"])).status_code == 404
    assert job not in [j["job_id"] for j in api.get("/api/v1/jobs").json()["jobs"]]
    assert len(applicants(api, hr, job)) == 3
