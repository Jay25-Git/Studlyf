"""Step 5: the organizer invites and assigns judges; a judge logs into the judge portal and scores against the rubric."""
import pytest

from conftest import auth, new_account
from test_04_submission import submission_stage_id


def submission_ids(db, flow):
    stage_id = submission_stage_id_cached(flow)
    rows = db.submission_data.find({"event_id": flow["event_id"], "stage_id": stage_id})
    return {("team" if r.get("team_id") == flow["team_id"] else "solo"): str(r["_id"]) for r in rows}


def submission_stage_id_cached(flow):
    return flow["submission_stage_id"]


def invite_judge(api, organizer, event_id, judge):
    return api.post(f"/api/v1/institution/events/{event_id}/judges",
                    json={"name": judge["user"].get("full_name") or "Judge", "email": judge["email"], "expertise": "AI"},
                    headers=auth(organizer["token"]))


def judge_record_id(api, organizer, email):
    r = api.get("/api/judges", headers=auth(organizer["token"]))
    assert r.status_code == 200, r.text
    return next(str(j.get("_id") or j.get("id")) for j in r.json() if str(j.get("email")).lower() == email.lower())


def assign(api, user, judge_id, ids):
    return api.post("/api/judges/assign", json={"judge_id": judge_id, "submission_ids": ids},
                    headers=auth(user["token"]) if user else {})


def score(api, judge, submission_id, event_id, scores, **extra):
    return api.post("/api/v1/institution/judge/score",
                    json={"submission_id": submission_id, "event_id": event_id, "scores": scores, "comments": "ok", **extra},
                    headers=auth(judge["token"]))


@pytest.fixture(scope="module")
def judges(api, db, flow):
    flow["submission_stage_id"] = submission_stage_id(api, flow["event_id"])
    flow["submissions"] = submission_ids(db, flow)
    return [new_account(api, db, "judge", full_name=f"Judge {n}") for n in ("Ada", "Grace")]


def test_organizer_invites_judges(api, flow, judges):
    for judge in judges:
        r = invite_judge(api, flow["organizer"], flow["event_id"], judge)
        assert r.status_code == 200, r.text
        assert r.json()["status"] == "success"


def test_builder_cannot_invite_judges(api, flow, judges):
    r = invite_judge(api, flow["leader"], flow["event_id"], judges[0])
    assert r.status_code == 403, r.text


def test_judge_sees_and_accepts_invitation(api, flow, judges):
    for judge in judges:
        r = api.get("/api/v1/institution/judge/my-invitations", headers=auth(judge["token"]))
        assert r.status_code == 200, r.text
        r = api.post("/api/v1/institution/judge/respond-invitation", json={"event_id": flow["event_id"], "accept": True},
                     headers=auth(judge["token"]))
        assert r.status_code == 200, r.text


def test_assigning_judges_needs_the_owning_organizer(api, flow, judges):
    jid = judge_record_id(api, flow["organizer"], judges[0]["email"])
    ids = list(flow["submissions"].values())
    assert assign(api, None, jid, ids).status_code == 401
    assert assign(api, flow["leader"], jid, ids).status_code == 403
    assert assign(api, flow["rival"], jid, ids).status_code == 403
    assert api.get("/api/judges", headers=auth(flow["leader"]["token"])).status_code == 403


def test_organizer_assigns_judges(api, flow, judges):
    ids = list(flow["submissions"].values())
    assert len(ids) == 2, flow["submissions"]
    for judge in judges:
        jid = judge_record_id(api, flow["organizer"], judge["email"])
        r = assign(api, flow["organizer"], jid, ids)
        assert r.status_code == 200, r.text
        judge["judge_record_id"] = jid


def test_judge_portal_lists_assignments_and_rubric(api, flow, judges):
    r = api.get("/api/v1/institution/judge/my-assignments", headers=auth(judges[0]["token"]))
    assert r.status_code == 200, r.text
    body = r.json()
    rows = body if isinstance(body, list) else body.get("assignments") or body.get("submissions") or []
    assigned = {str(a.get("_id") or a.get("submission_id")) for a in rows}
    assert set(flow["submissions"].values()) <= assigned, rows
    r = api.get(f"/api/v1/institution/judge/criteria/{flow['event_id']}", headers=auth(judges[0]["token"]))
    assert r.status_code == 200, r.text
    assert {c["name"]: c["max_points"] for c in r.json()} == {"Innovation": 40, "Execution": 40, "Presentation": 20}


def test_scores_outside_the_rubric_are_rejected(api, flow, judges):
    sid = flow["submissions"]["team"]
    over = score(api, judges[0], sid, flow["event_id"], {"Innovation": 41, "Execution": 10, "Presentation": 10})
    assert over.status_code == 400, over.text
    negative = score(api, judges[0], sid, flow["event_id"], {"Innovation": -1})
    assert negative.status_code == 400, negative.text
    unknown = score(api, judges[0], sid, flow["event_id"], {"Vibes": 5})
    assert unknown.status_code == 400, unknown.text


def test_judges_score_submissions(api, db, flow, judges):
    team, solo = flow["submissions"]["team"], flow["submissions"]["solo"]
    # Team Alpha should win: 90 and 86 vs the solo entry's 60 and 64
    for judge, team_pts, solo_pts in ((judges[0], (36, 36, 18), (24, 24, 12)), (judges[1], (35, 34, 17), (26, 26, 12))):
        r = score(api, judge, team, flow["event_id"], dict(zip(("Innovation", "Execution", "Presentation"), team_pts)))
        assert r.status_code == 200, r.text
        r = score(api, judge, solo, flow["event_id"], dict(zip(("Innovation", "Execution", "Presentation"), solo_pts)))
        assert r.status_code == 200, r.text
    assert db.scores.count_documents({"submission_id": team}) == 2


def test_scored_submissions_stay_in_every_judges_portal(api, flow, judges):
    """After one judge scores, the status changes; the other judges must still see it (and can revise)."""
    for judge in judges:
        r = api.get("/api/v1/institution/judge/my-assignments", headers=auth(judge["token"]))
        assert r.status_code == 200, r.text
        body = r.json()
        rows = body if isinstance(body, list) else body.get("assignments") or body.get("submissions") or []
        assert set(flow["submissions"].values()) <= {str(a.get("_id")) for a in rows}, (judge["email"], rows)


def test_judge_cannot_overwrite_another_judges_score(api, db, flow, judges):
    team = flow["submissions"]["team"]
    victim_id = judges[1]["user"]["user_id"]
    r = score(api, judges[0], team, flow["event_id"], {"Innovation": 1, "Execution": 1, "Presentation": 1}, judge_id=victim_id)
    assert r.status_code == 200, r.text  # accepted, but recorded as judge 0's own score
    victim = db.scores.find_one({"submission_id": team, "judge_id": victim_id})
    assert victim["total_score"] == 86
    # restore judge 0's real score
    assert score(api, judges[0], team, flow["event_id"], {"Innovation": 36, "Execution": 36, "Presentation": 18}).status_code == 200


def test_unassigned_judge_cannot_score(api, db, flow):
    stranger = new_account(api, db, "judge", full_name="Judge Stranger")
    r = score(api, stranger, flow["submissions"]["team"], flow["event_id"], {"Innovation": 40, "Execution": 40, "Presentation": 20})
    assert r.status_code == 403, r.text


def test_standings_and_other_teams_work_stay_private_until_results(api, flow):
    """Judging is done but results aren't published: only the organizer sees scores and submissions."""
    eid = flow["event_id"]
    for path in (f"/api/hackathons/events/{eid}/submissions", f"/api/hackathons/events/{eid}/leaderboard",
                 f"/api/judging/leaderboard/{eid}", f"/api/v1/institution/leaderboard/{eid}"):
        for who in (None, flow["leader"], flow["rival"]):
            r = api.get(path, headers=auth(who["token"]) if who else {})
            assert r.status_code == 200 and r.json() == [], (path, who and who["email"], r.text[:200])
    assert api.get(f"/api/judging/scores/{eid}").status_code == 401
    assert api.get(f"/api/judging/scores/{eid}", headers=auth(flow["rival"]["token"])).status_code == 403
    assert api.get(f"/api/judging/scores/{eid}", headers=auth(flow["organizer"]["token"])).status_code == 200
    assert api.get(f"/api/judges/scores/{flow['submissions']['team']}", headers=auth(flow["leader"]["token"])).status_code == 403


def test_signed_up_judge_session_survives_a_reload(api, judges):
    """The app restores sessions with /api/auth/me; it returned 500 for judges with an account."""
    r = api.get("/api/auth/me", headers=auth(judges[0]["token"]))
    assert r.status_code == 200, r.text
    assert r.json()["role"] == "judge" and r.json()["email"] == judges[0]["email"]
