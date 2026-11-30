"""Unit tests for the builder score and the GitHub / LeetCode / Codeforces fetchers (no network).

Run from services/api:  python -m pytest tests/test_proof_score.py -q
"""
import asyncio
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from services import dev_stats_service as ds  # noqa: E402
from services import proof_score_service as ps  # noqa: E402

NOW = datetime(2026, 12, 1, tzinfo=timezone.utc)


def real(p):
    return bool(p.get("description")) and bool(p.get("repo_url") or p.get("demo_url"))


def score(**kw):
    base = dict(evaluations=[], gh=None, gh_verified=False, lc=None, lc_verified=False, cf=None, cf_verified=False,
                projects=[], is_real_project=real, skills_detailed=[], upvotes=0, completeness=0, accounts={})
    base.update(kw)
    return ps.builder_score(**base)


# ── Handles ───────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("raw,handle", [
    ("octocat", "octocat"), ("@octocat", "octocat"), ("https://github.com/octocat", "octocat"),
    ("github.com/octo-cat/", "octo-cat"), ("bad handle", None), ("-x", None),
])
def test_github_handle(raw, handle):
    assert ds.parse_github_handle(raw) == handle


def test_other_handles():
    assert ds.parse_leetcode_handle("https://leetcode.com/u/jay_25/") == "jay_25"
    assert ds.parse_codeforces_handle("https://codeforces.com/profile/tourist") == "tourist"
    assert ds.parse_linkedin_url("linkedin.com/in/esaieshwar") == "https://linkedin.com/in/esaieshwar"
    assert ds.parse_linkedin_url("https://evil.com/in/x") is None


# ── Hackathons ────────────────────────────────────────────────────────────────

def ev(event_id, kind="evaluation", result=None, status="ranked", title="Hack"):
    eid = f"res:{event_id}:u1" if kind == "evaluation" else f"cert:{event_id}-c" if kind in ("award", "participation") else f"sub:{event_id}:u1"
    return {"evaluation_id": eid, "kind": kind, "opportunity_title": title, "result": result, "final_status": status,
            "evaluated_at": "2026-11-20T00:00:00+00:00"}


def test_win_is_worth_400_and_beats_maxed_unjudged_profile():
    win = [ev("e1", result="Rank 1 of 20", title="Hack A"), ev("e1", kind="award", status="winner", title="Hack A")]
    s = score(evaluations=win)
    assert s["buckets"]["hackathons"]["points"] == 400
    assert len(s["buckets"]["hackathons"]["events"]) == 1  # result row and certificate merge into one event
    assert s["judged"] is True


def test_participation_is_40_and_mid_rank_curve():
    assert ps.event_points({"submitted": True}) == 40
    assert ps.event_points({"submitted": True, "rank": 11, "total": 20}) == pytest.approx(40 + 160 * 0.5)


def test_diminishing_returns_and_cap():
    evals = [ev(f"e{i}", result="Rank 1 of 10", title=f"H{i}") for i in range(8)]
    pts = score(evaluations=evals)["buckets"]["hackathons"]["points"]
    assert pts == 600  # 200 * (1 + .7 + .5 + .35 + .25 + .2*3) = 680 -> capped


# ── GitHub ────────────────────────────────────────────────────────────────────

GH = {"commits": 300, "prs_total": 20, "prs_merged": 12, "prs_merged_external": 5, "original_repos": 8, "stars": 30,
      "active_weeks_90d": 10, "account_age_days": 800, "languages": [{"name": "TypeScript", "share": 60}, {"name": "Python", "share": 40}],
      "frameworks": [{"name": "react", "repos": 3}]}


def test_unverified_github_scores_zero_but_shows_potential():
    s = score(gh=GH, gh_verified=False, accounts={"github": {"handle": "jay", "verified": False}})
    assert s["buckets"]["github"]["points"] == 0
    assert s["buckets"]["github"]["potential"] > 100
    assert s["git_score"] == round(s["buckets"]["github"]["potential"] / 2)
    assert any("Verify your GitHub" in h for h in s["hints"])


def test_verified_github_counts_and_external_prs_weigh_more():
    s = score(gh=GH, gh_verified=True)
    assert 100 < s["buckets"]["github"]["points"] <= 200
    own_only = dict(GH, prs_merged_external=0)
    assert ps.github_bucket(own_only, True)["points"] < s["buckets"]["github"]["points"]


def test_github_cap_and_empty():
    huge = dict(GH, commits=10**6, prs_merged=2 * 10**4, prs_merged_external=10**4, stars=10**5, original_repos=500, active_weeks_90d=13)
    assert ps.github_bucket(huge, True)["points"] == 200
    assert ps.github_bucket(None, True)["points"] == 0


# ── Coding ────────────────────────────────────────────────────────────────────

def test_coding_sites():
    lc = {"solved_easy": 150, "solved_medium": 200, "solved_hard": 40, "contest_rating": 1900}
    cf = {"rating": 1600, "max_rating": 1750, "contests": 25, "solved_total": 400}
    s = score(lc=lc, lc_verified=True, cf=cf, cf_verified=True)
    assert 60 < s["buckets"]["coding"]["points"] <= 100
    assert score(lc=lc, cf=cf)["buckets"]["coding"]["points"] == 0  # unverified


# ── Projects, skills, community, totals ───────────────────────────────────────

def test_projects_skills_community_caps():
    projects = [{"title": f"P{i}", "description": "x", "repo_url": "r", "demo_url": "d"} for i in range(5)]
    skills = [{"name": "React", "level": "evaluated"}, {"name": "Go", "level": "evidence_backed"}, {"name": "Rust", "level": "self_reported"}]
    s = score(projects=projects, skills_detailed=skills, upvotes=10**6)
    assert s["buckets"]["projects"]["points"] == 50
    assert s["buckets"]["skills"]["points"] == 7   # self-reported earns nothing
    assert s["buckets"]["community"]["points"] == 25


def test_unjudged_max_is_400():
    s = score(gh=dict(GH, commits=10**6, prs_merged=2 * 10**4, prs_merged_external=10**4, stars=10**5, original_repos=500, active_weeks_90d=13),
              gh_verified=True,
              lc={"solved_easy": 900, "solved_medium": 1500, "solved_hard": 600, "contest_rating": 3000}, lc_verified=True,
              cf={"rating": 3500, "max_rating": 3600, "contests": 200, "solved_total": 3000}, cf_verified=True,
              projects=[{"title": "p", "description": "x", "repo_url": "r", "demo_url": "d"}] * 3,
              skills_detailed=[{"name": "a", "level": "evaluated"}] * 10, upvotes=10**6)
    assert s["total"] == 400
    assert s["judged"] is False


def test_stacks_merge_sources():
    stacks = ps.tech_stacks(GH, {"languages": [{"name": "Python3", "solved": 300}]}, {"languages": [{"name": "GNU G++17 7.3.0", "solved": 200}]},
                            [{"name": "React", "level": "evaluated"}])
    names = [s["name"] for s in stacks]
    assert names[0] == "TypeScript"
    py = next(s for s in stacks if s["name"] == "Python")
    assert set(py["sources"]) == {"github", "leetcode"}
    react = next(s for s in stacks if s["name"] == "react" or s["name"] == "React")
    assert "judged" in react["sources"] or "github" in react["sources"]
    assert "C++" in names


# ── Fetchers (mocked HTTP) ────────────────────────────────────────────────────

def _install(handler):
    ds.set_client_factory(lambda: httpx.AsyncClient(transport=httpx.MockTransport(handler)))


def test_fetch_github_summarizes():
    recent = (datetime.now(timezone.utc) - timedelta(days=10)).isoformat()

    def handler(req: httpx.Request):
        p, q = req.url.path, req.url.params.get("q", "")
        if p == "/users/jay":
            return httpx.Response(200, json={"login": "jay", "bio": "builder studlyf-abc123", "created_at": "2022-01-01T00:00:00Z",
                                             "public_repos": 3, "followers": 4, "html_url": "https://github.com/jay"})
        if p == "/users/jay/repos":
            return httpx.Response(200, json=[
                {"name": "a", "fork": False, "size": 500, "pushed_at": recent, "language": "TypeScript", "stargazers_count": 5, "topics": ["react"]},
                {"name": "b", "fork": True, "size": 900, "pushed_at": recent, "language": "Go", "stargazers_count": 50},
            ])
        if p == "/users/jay/events/public":
            return httpx.Response(200, json=[{"type": "PushEvent", "created_at": recent}])
        if p == "/search/commits":
            return httpx.Response(200, json={"total_count": 120})
        if p == "/search/issues":
            n = 2 if "-user:" in q else 6 if "is:merged" in q else 9
            return httpx.Response(200, json={"total_count": n})
        return httpx.Response(404)

    _install(handler)
    s = asyncio.run(ds.fetch_github("jay"))
    assert (s["commits"], s["prs_total"], s["prs_merged"], s["prs_merged_external"]) == (120, 9, 6, 2)
    assert s["original_repos"] == 1 and s["stars"] == 5  # the fork doesn't count
    assert s["languages"][0]["name"] == "TypeScript" and s["frameworks"][0]["name"] == "react"
    assert s["active_weeks_90d"] == 1
    assert ds.code_in_profile("github", s, "studlyf-abc123")
    assert not ds.code_in_profile("github", s, "studlyf-zzz999")


def test_fetch_github_errors():
    _install(lambda req: httpx.Response(404))
    with pytest.raises(ds.DevStatsError) as e:
        asyncio.run(ds.fetch_github("nobody"))
    assert e.value.status == 404
    _install(lambda req: httpx.Response(403, headers={"x-ratelimit-remaining": "0"}, text="rate limit"))
    with pytest.raises(ds.DevStatsError) as e:
        asyncio.run(ds.fetch_github("jay"))
    assert e.value.status == 429


def test_fetch_leetcode_and_codeforces():
    def handler(req: httpx.Request):
        if req.url.host == "leetcode.com":
            body = json.loads(req.content)
            assert body["variables"]["username"] == "jay"
            return httpx.Response(200, json={"data": {
                "matchedUser": {"username": "jay", "profile": {"aboutMe": "studlyf-111aaa", "realName": "Jay", "ranking": 1000},
                                "submitStatsGlobal": {"acSubmissionNum": [{"difficulty": "All", "count": 60}, {"difficulty": "Easy", "count": 30},
                                                                         {"difficulty": "Medium", "count": 25}, {"difficulty": "Hard", "count": 5}]},
                                "languageProblemCount": [{"languageName": "Python3", "problemsSolved": 50}]},
                "userContestRanking": {"rating": 1650.4, "attendedContestsCount": 7, "topPercentage": 20.1}}})
        m = req.url.path.rsplit("/", 1)[-1]
        if m == "user.info":
            return httpx.Response(200, json={"status": "OK", "result": [{"handle": "jay", "rating": 1500, "maxRating": 1550, "rank": "specialist",
                                                                          "firstName": "studlyf-222bbb"}]})
        if m == "user.rating":
            return httpx.Response(200, json={"status": "OK", "result": [{}, {}, {}]})
        if m == "user.status":
            ok = {"verdict": "OK", "programmingLanguage": "GNU G++17 7.3.0"}
            return httpx.Response(200, json={"status": "OK", "result": [
                {**ok, "problem": {"contestId": 1, "index": "A"}}, {**ok, "problem": {"contestId": 1, "index": "A"}},
                {**ok, "problem": {"contestId": 2, "index": "B"}}, {"verdict": "WRONG_ANSWER", "problem": {"contestId": 3, "index": "C"}}]})
        return httpx.Response(404)

    _install(handler)
    lc = asyncio.run(ds.fetch_leetcode("jay"))
    assert (lc["solved_total"], lc["contest_rating"], lc["contests"]) == (60, 1650, 7)
    assert ds.code_in_profile("leetcode", lc, "studlyf-111aaa")
    cf = asyncio.run(ds.fetch_codeforces("jay"))
    assert (cf["rating"], cf["contests"], cf["solved_total"]) == (1500, 3, 2)
    assert ds.code_in_profile("codeforces", cf, "studlyf-222bbb")


def test_leetcode_and_codeforces_not_found():
    _install(lambda req: httpx.Response(200, json={"data": {"matchedUser": None}}) if req.url.host == "leetcode.com"
             else httpx.Response(400, json={"status": "FAILED", "comment": "handles: User with handle x not found"}))
    with pytest.raises(ds.DevStatsError):
        asyncio.run(ds.fetch_leetcode("x"))
    with pytest.raises(ds.DevStatsError) as e:
        asyncio.run(ds.fetch_codeforces("xyz"))
    assert e.value.status == 404
