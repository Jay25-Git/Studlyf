"""Step 9: proof profiles (linked accounts, builder score, proof cards) and STUDLYF Hire
(recruiter jobs, applicant pipeline, talent search, outreach, metered email, credits).

No calls leave the machine: GitHub/LeetCode/Codeforces stats are written straight into the
database the way a successful refresh + verify would leave them (the fetchers have their own
unit tests with mocked HTTP in tests/test_proof_score.py).
"""
from datetime import datetime, timezone

import pytest

from conftest import auth, new_account, signup, unique_email, PASSWORD

GH_STATS = {
    "handle": "flow-builder", "bio": "", "avatar_url": None, "commits": 240, "prs_total": 14, "prs_merged": 9,
    "prs_merged_external": 4, "original_repos": 6, "own_repos": 7, "stars": 22, "active_weeks_90d": 8,
    "account_age_days": 700, "languages": [{"name": "TypeScript", "share": 55}, {"name": "Python", "share": 45}],
    "frameworks": [{"name": "react", "repos": 3}], "top_repos": [], "fetched_at": "2026-12-01T00:00:00+00:00",
}
LC_STATS = {"handle": "flowlc", "about": "", "solved_easy": 80, "solved_medium": 90, "solved_hard": 12, "solved_total": 182,
            "contest_rating": 1720, "contests": 9, "languages": [{"name": "Python3", "solved": 150}]}


@pytest.fixture(scope="module")
def builder(api, db):
    b = new_account(api, db, "student", full_name="Proof Builder", college_name="Flow College", graduation_year="2027")
    r = api.put("/api/v1/me/talent-visibility", json={"hrDiscoverable": True}, headers=auth(b["token"]))
    assert r.status_code == 200, r.text
    return b


@pytest.fixture(scope="module")
def recruiter(api, db):
    return new_account(api, db, "recruiter", full_name="Rita Recruiter", institution_name="Acme Robotics")


def test_builder_links_accounts_and_gets_codes(api, builder):
    h = auth(builder["token"])
    bad = api.put("/api/v1/proof/me/accounts", json={"github": "not a handle!"}, headers=h)
    assert bad.status_code == 400
    bad_li = api.put("/api/v1/proof/me/accounts", json={"linkedin": "https://evil.example/in/x"}, headers=h)
    assert bad_li.status_code == 400
    r = api.put("/api/v1/proof/me/accounts", json={
        "github": "https://github.com/flow-builder", "leetcode": "flowlc", "codeforces": "flowcf",
        "linkedin": "linkedin.com/in/proof-builder"}, headers=h)
    assert r.status_code == 200, r.text
    acc = r.json()["accounts"]
    assert acc["github"]["handle"] == "flow-builder" and acc["github"]["verified"] is False
    assert acc["github"]["code"].startswith("studlyf-")
    assert acc["linkedin"]["url"] == "https://linkedin.com/in/proof-builder"


def test_unverified_stats_show_but_score_nothing(api, db, builder):
    uid = builder["user"]["user_id"]
    db.proof_profiles.update_one({"user_id": uid}, {"$set": {"stats.github": GH_STATS, "stats.leetcode": LC_STATS}})
    r = api.get("/api/v1/proof/me", headers=auth(builder["token"]))
    assert r.status_code == 200, r.text
    score = r.json()["score"]
    assert score["buckets"]["github"]["points"] == 0
    assert score["buckets"]["github"]["potential"] > 0
    assert score["git_score"] > 0
    assert any("Verify your GitHub" in h for h in score["hints"])


def test_verified_accounts_raise_the_score(api, db, builder):
    uid = builder["user"]["user_id"]
    now = datetime.now(timezone.utc).isoformat()
    db.proof_profiles.update_one({"user_id": uid}, {"$set": {"accounts.github.verified": True, "accounts.github.verified_at": now,
                                                             "accounts.leetcode.verified": True}})
    r = api.get("/api/v1/proof/me", headers=auth(builder["token"]))
    score = r.json()["score"]
    assert score["buckets"]["github"]["points"] > 50
    assert score["buckets"]["coding"]["points"] > 0
    assert score["total"] <= 400 and score["judged"] is False
    assert {"TypeScript", "Python"} <= {s["name"] for s in score["stacks"]}


def test_refresh_needs_a_connected_site(api, db):
    other = new_account(api, db, "student", full_name="No Links")
    r = api.post("/api/v1/proof/me/refresh", json={}, headers=auth(other["token"]))
    assert r.status_code == 400


def test_judged_hackathon_counts_for_the_leader(api, flow):
    if "leader" not in flow:
        pytest.skip("run with the earlier flow steps")
    r = api.get("/api/v1/proof/me", headers=auth(flow["leader"]["token"]))
    assert r.status_code == 200, r.text
    score = r.json()["score"]
    assert score["judged"] is True
    assert score["buckets"]["hackathons"]["points"] >= 40


def test_proof_card_issue_view_revoke(api, builder):
    h = auth(builder["token"])
    r = api.post("/api/v1/proof/me/card", headers=h)
    assert r.status_code == 200, r.text
    card = r.json()
    cid = card["card_id"]
    assert cid.startswith("SL-") and len(cid) == 12
    public = api.get(f"/api/v1/proof/card/{cid.lower()}")
    assert public.status_code == 200
    body = public.text
    assert builder["email"] not in body and "user_id" not in public.json()
    snap = public.json()["snapshot"]
    assert snap["name"] == "Proof Builder" and snap["git_score"] > 0 and snap["stacks"]
    assert api.delete(f"/api/v1/proof/me/card/{cid}", headers=h).status_code == 200
    assert api.get(f"/api/v1/proof/card/{cid}").json()["revoked"] is True
    assert api.get("/api/v1/proof/card/SL-NOPE-NOPE").status_code == 404
    # A fresh card for the later steps
    assert api.post("/api/v1/proof/me/card", headers=h).status_code == 200


def test_recruiter_signup_needs_company(api):
    r = api.post("/api/auth/signup", json={"email": unique_email("rec"), "password": PASSWORD, "full_name": "R", "role": "recruiter"})
    assert r.status_code == 400


def test_roles_are_kept_apart(api, builder, recruiter):
    assert api.get("/api/v1/hire/me", headers=auth(builder["token"])).status_code == 403
    assert api.get("/api/v1/proof/me", headers=auth(recruiter["token"])).status_code == 403
    me = api.get("/api/v1/hire/me", headers=auth(recruiter["token"]))
    assert me.status_code == 200, me.text
    assert me.json()["org"]["name"] == "Acme Robotics"
    assert me.json()["org"]["usage"]["free_reach_outs"] >= 1


def test_recruiter_posts_a_job(api, recruiter, flow):
    h = auth(recruiter["token"])
    bad = api.post("/api/v1/hire/jobs", json={"title": "No description"}, headers=h)
    assert bad.status_code == 400
    r = api.post("/api/v1/hire/jobs", json={
        "title": "Frontend Intern", "type": "internship", "workplace": "remote", "location": "Hyderabad",
        "pay": "₹25,000/month", "description": "Build the STUDLYF-style receipts UI with us.",
        "stacks": "React, TypeScript", "questions": [{"text": "Link one thing you shipped", "required": True}],
    }, headers=h)
    assert r.status_code == 200, r.text
    flow["job_id"] = r.json()["job"]["job_id"]
    listed = api.get("/api/v1/jobs", params={"stack": "react"})
    assert any(j["job_id"] == flow["job_id"] for j in listed.json()["jobs"])
    assert api.get(f"/api/v1/jobs/{flow['job_id']}").json()["org"]["name"] == "Acme Robotics"


def test_builder_applies(api, builder, recruiter, flow):
    h = auth(builder["token"])
    job = api.get(f"/api/v1/jobs/{flow['job_id']}").json()["job"]
    qid = job["questions"][0]["id"]
    missing = api.post(f"/api/v1/jobs/{flow['job_id']}/apply", json={"answers": {}}, headers=h)
    assert missing.status_code == 400
    r = api.post(f"/api/v1/jobs/{flow['job_id']}/apply", json={"answers": {qid: "https://example.com/shipped"}, "note": "Hi!"}, headers=h)
    assert r.status_code == 200, r.text
    assert api.post(f"/api/v1/jobs/{flow['job_id']}/apply", json={"answers": {qid: "again"}}, headers=h).status_code == 409
    assert api.post(f"/api/v1/jobs/{flow['job_id']}/apply", json={}, headers=auth(recruiter["token"])).status_code == 403


def test_pipeline_shows_proof_and_moves_stage(api, builder, recruiter, flow):
    h = auth(recruiter["token"])
    r = api.get(f"/api/v1/hire/jobs/{flow['job_id']}/applicants", headers=h)
    assert r.status_code == 200, r.text
    apps = r.json()["applicants"]
    assert len(apps) == 1
    a = apps[0]
    assert a["candidate"]["name"] == "Proof Builder" and a["candidate"]["git_score"] > 0
    assert "TypeScript" in a["candidate"]["stacks"] and a["card_id"]
    assert "email" not in a["candidate"]
    flow["application_id"] = a["application_id"]
    moved = api.patch(f"/api/v1/hire/applications/{a['application_id']}", json={"stage": "interview", "rating": 4}, headers=h)
    assert moved.status_code == 200, moved.text
    assert api.patch(f"/api/v1/hire/applications/{a['application_id']}", json={"stage": "nope"}, headers=h).status_code == 400
    mine = api.get("/api/v1/jobs/me/applications", headers=auth(builder["token"])).json()["applications"]
    assert mine[0]["status"] == "Interview"


def test_other_recruiters_cannot_see_the_pipeline(api, db, flow):
    other = new_account(api, db, "recruiter", full_name="Other", institution_name="Other Co")
    h = auth(other["token"])
    assert api.get(f"/api/v1/hire/jobs/{flow['job_id']}/applicants", headers=h).status_code == 404
    assert api.patch(f"/api/v1/hire/applications/{flow['application_id']}", json={"stage": "hired"}, headers=h).status_code == 404


def test_talent_search_filters(api, db, builder, recruiter):
    h = auth(recruiter["token"])
    r = api.get("/api/v1/hire/talent", params={"stack": "TypeScript"}, headers=h)
    assert r.status_code == 200, r.text
    ids = [x["user_id"] for x in r.json()["results"]]
    assert builder["user"]["user_id"] in ids
    assert r.json()["popular_stacks"]
    none = api.get("/api/v1/hire/talent", params={"stack": "TypeScript", "min_score": 999}, headers=h).json()
    assert builder["user"]["user_id"] not in [x["user_id"] for x in none["results"]]
    hidden = new_account(api, db, "student", full_name="Hidden Builder")
    api.get("/api/v1/proof/me", headers=auth(hidden["token"]))  # computes a score row, but not discoverable
    found = api.get("/api/v1/hire/talent", params={"q": "Hidden Builder"}, headers=h).json()["results"]
    assert not found


def test_reach_out_is_charged_once_and_reaches_the_builder(api, builder, recruiter, flow):
    h = auth(recruiter["token"])
    uid = builder["user"]["user_id"]
    assert api.post(f"/api/v1/hire/talent/{uid}/reach-out", json={}, headers=h).status_code == 400
    r = api.post(f"/api/v1/hire/talent/{uid}/reach-out", json={"message": "Loved your PRs. Chat?", "role_title": "Frontend Intern"}, headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["cost"] == 0  # inside the free monthly allowance
    flow["invitation_id"] = r.json()["invitation_id"]
    again = api.post(f"/api/v1/hire/talent/{uid}/reach-out", json={"message": "again"}, headers=h).json()
    assert again["repeat"] is True and again["cost"] == 0
    invites = api.get("/api/v1/me/hr-invitations", headers=auth(builder["token"]))
    assert invites.status_code == 200
    assert flow["invitation_id"] in invites.text
    inbox = api.get("/api/v1/hire/inbox", headers=h).json()["threads"]
    assert inbox[0]["invitation_id"] == flow["invitation_id"]
    thread = api.get(f"/api/v1/hire/inbox/{flow['invitation_id']}", headers=h)
    assert thread.status_code == 200, thread.text


def test_email_is_free_then_needs_credits(api, db, recruiter, flow):
    h = auth(recruiter["token"])
    r = api.post(f"/api/v1/hire/applications/{flow['application_id']}/email",
                 json={"subject": "Interview slot", "body": "Does Thursday 4pm work?"}, headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["cost"] == 0
    org = api.get("/api/v1/hire/me", headers=h).json()["org"]
    month = org["usage"]["month"]
    db.hire_orgs.update_one({"org_id": org["org_id"]}, {"$set": {f"usage.{month}.emails": org["usage"]["free_emails"], "credits": 0}})
    broke = api.post(f"/api/v1/hire/applications/{flow['application_id']}/email", json={"subject": "Hi", "body": "Again"}, headers=h)
    assert broke.status_code == 402
    flow["org_id"] = org["org_id"]


def test_credit_request_and_admin_grant(api, db, recruiter, flow):
    h = auth(recruiter["token"])
    req = api.post("/api/v1/hire/me/credits/request", json={"pack": "starter"}, headers=h)
    assert req.status_code == 200, req.text
    assert api.post("/api/v1/hire/admin/grant", json={"org_id": flow["org_id"], "credits": 50}, headers=h).status_code == 403
    admin = new_account(api, db, "student", full_name="Admin")
    db.users.update_one({"user_id": admin["user"]["user_id"]}, {"$set": {"role": "super_admin"}})
    g = api.post("/api/v1/hire/admin/grant", json={"org_id": flow["org_id"], "credits": 50,
                                                   "request_id": req.json()["request"]["request_id"]}, headers=auth(admin["token"]))
    assert g.status_code == 200, g.text
    assert g.json()["credits"] == 50
    paid = api.post(f"/api/v1/hire/applications/{flow['application_id']}/email", json={"subject": "Hi", "body": "Paid one"}, headers=h)
    assert paid.status_code == 200, paid.text
    assert paid.json()["cost"] == 1
    ledger = api.get("/api/v1/hire/me/ledger", headers=h).json()
    assert [row["delta"] for row in ledger["ledger"]][:2] == [-1, 50]
    assert ledger["requests"][0]["status"] == "granted"
