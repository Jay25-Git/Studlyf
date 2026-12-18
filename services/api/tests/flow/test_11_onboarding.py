"""Step 11: builder onboarding. A new builder is sent through setup, saves each step, and finishing
issues their first proof card. Recruiters and already-complete profiles are not sent through it."""
import pytest

from conftest import auth, new_account

BASICS = {"firstName": "Onboard", "lastName": "Builder", "college": "Flow Institute of Technology",
          "degree": "B.Tech CSE", "graduationYear": "2027",
          "bio": "I build web apps with React and FastAPI and love shipping side projects with friends."}
SKILLS = {"skills": ["React", "Python", "FastAPI", "MongoDB"]}
PROJECT = {"title": "Campus Bites", "link": "github.com/onboard-builder/campus-bites", "tech": ["React", "FastAPI"],
           "description": "A food ordering app for our college canteen with live order tracking and payments."}
LINKS = {"github": "onboard-builder", "linkedin": "https://www.linkedin.com/in/onboard-builder"}
GOALS = {"preferredRole": "Full stack developer", "availability": "within_1_month", "hrDiscoverable": True}


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    """Finishing setup fetches stats for linked accounts; answer from here instead of GitHub."""
    from services import dev_stats_service as ds

    async def github(handle):
        return {"handle": handle, "bio": "", "avatar_url": None, "commits": 120, "prs_total": 6, "prs_merged": 4,
                "prs_merged_external": 1, "original_repos": 5, "own_repos": 6, "stars": 9, "active_weeks_90d": 6,
                "account_age_days": 500, "languages": [{"name": "Python", "share": 60}, {"name": "TypeScript", "share": 40}],
                "frameworks": [], "top_repos": []}

    monkeypatch.setitem(ds.FETCHERS, "github", github)
    yield


@pytest.fixture(scope="module")
def builder(api, db):
    return new_account(api, db, "student", full_name="Onboard Builder")


def test_new_builder_must_onboard(api, builder):
    r = api.get("/api/v1/me/onboarding", headers=auth(builder["token"]))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["required"] is True and body["completed"] is False
    assert set(body["steps"]) == {"basics", "skills", "project", "links", "goals"}
    assert not any(body["steps"].values())
    assert body["prefill"]["firstName"] == "Onboard"


def test_cannot_finish_early(api, builder):
    r = api.post("/api/v1/me/onboarding/complete", headers=auth(builder["token"]))
    assert r.status_code == 400


def test_steps_validate_input(api, builder):
    h = auth(builder["token"])
    assert api.put("/api/v1/me/onboarding/basics", json={**BASICS, "bio": "hi"}, headers=h).status_code == 400
    assert api.put("/api/v1/me/onboarding/skills", json={"skills": ["React"]}, headers=h).status_code == 400
    assert api.put("/api/v1/me/onboarding/links", json={}, headers=h).status_code == 400
    assert api.put("/api/v1/me/onboarding/goals", json={**GOALS, "availability": "someday"}, headers=h).status_code == 400
    assert api.put("/api/v1/me/onboarding/nope", json={}, headers=h).status_code == 404


def test_each_step_saves_and_completes(api, builder, db):
    h = auth(builder["token"])
    for step, data in (("basics", BASICS), ("skills", SKILLS), ("project", PROJECT), ("links", LINKS), ("goals", GOALS)):
        r = api.put(f"/api/v1/me/onboarding/{step}", json=data, headers=h)
        assert r.status_code == 200, f"{step}: {r.text}"
        assert r.json()["steps"][step] is True, f"{step} not done: {r.json()['hints']}"
    body = r.json()
    assert body["ready"] is True and body["score"] >= 90
    profile = db.learner_profiles.find_one({"user_id": builder["user"]["user_id"]})
    assert profile["projects"][profile["onboardingProjectIndex"]]["link"].startswith("https://github.com/")
    assert {e["skill"] for e in profile["skillEvidence"]} == {"React", "FastAPI"}
    assert profile["hrDiscoverable"] is True


def test_project_step_is_idempotent(api, builder, db):
    h = auth(builder["token"])
    r = api.put("/api/v1/me/onboarding/project", json={**PROJECT, "title": "Campus Bites v2"}, headers=h)
    assert r.status_code == 200, r.text
    profile = db.learner_profiles.find_one({"user_id": builder["user"]["user_id"]})
    assert len(profile["projects"]) == 1 and profile["projects"][0]["title"] == "Campus Bites v2"
    assert r.json()["steps"]["project"] is True


def test_finishing_issues_a_card(api, builder, db):
    h = auth(builder["token"])
    r = api.post("/api/v1/me/onboarding/complete", headers=h)
    assert r.status_code == 200, r.text
    card = r.json()["card"]
    assert card["card_id"].startswith("SL-") and card["snapshot"]["name"] == "Onboard Builder"
    assert card["snapshot"]["college"] == "Flow Institute of Technology"
    assert card["snapshot"]["github"]["commits"] == 120  # stats fetched on finish
    public = api.get(f"/api/v1/proof/card/{card['card_id']}")
    assert public.status_code == 200
    status = api.get("/api/v1/me/onboarding", headers=h).json()
    assert status["required"] is False and status["completed"] is True
    assert db.users.find_one({"user_id": builder["user"]["user_id"]})["onboarding_completed_at"]


def test_recruiters_skip_onboarding(api, db):
    rec = new_account(api, db, "recruiter", full_name="Skip Recruiter", institution_name="Skip Co")
    body = api.get("/api/v1/me/onboarding", headers=auth(rec["token"])).json()
    assert body["required"] is False and body["builder"] is False
    assert api.put("/api/v1/me/onboarding/basics", json=BASICS, headers=auth(rec["token"])).status_code == 403
