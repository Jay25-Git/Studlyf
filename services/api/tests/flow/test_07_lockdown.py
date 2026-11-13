"""Step 3 lock-down: write routes used around the hackathon reject anonymous and wrong-owner callers."""
import json

from conftest import SUPER_ADMIN_EMAIL, auth, new_account


def test_organizer_only_event_actions_reject_anonymous_and_rivals(api, flow):
    eid = flow["closed_event_id"]
    calls = [
        ("post", f"/api/v1/institution/finalize-event/{eid}", None),
        ("post", f"/api/v1/institution/leaderboard/{eid}/refresh", None),
        ("post", f"/api/direct-sync/force-update/{eid}", None),
        ("post", f"/api/stage-sync/event/{eid}/sync-to-opportunities", None),
        ("get", f"/api/v1/institution/leaderboard/{eid}/export-pdf", None),
    ]
    for method, path, body in calls:
        anon = getattr(api, method)(path, **({"json": body} if body is not None else {}))
        assert anon.status_code == 401, (path, anon.status_code, anon.text[:200])
        rival = getattr(api, method)(path, headers=auth(flow["rival"]["token"]), **({"json": body} if body is not None else {}))
        assert rival.status_code == 403, (path, rival.status_code, rival.text[:200])


def test_participant_records_need_the_owner(api, db, flow):
    p = db.participants.find_one({"event_id": flow["event_id"], "user_id": flow["leader"]["user"]["user_id"]})
    r = api.patch(f"/api/v1/institution/participants/{p['_id']}/verify", json={"payment_verified": True})
    assert r.status_code == 401, r.text
    r = api.patch(f"/api/v1/institution/participants/{p['_id']}/verify", json={"payment_verified": True},
                  headers=auth(flow["rival"]["token"]))
    assert r.status_code == 403, r.text
    card = {"event_id": flow["event_id"], "participant_id": str(p["_id"]), "bullet_points": ["hijacked"]}
    assert api.patch("/api/v1/participant-card", json=card).status_code == 401
    assert api.patch("/api/v1/participant-card", json=card, headers=auth(flow["solo"]["token"])).status_code == 403
    assert api.patch("/api/v1/participant-card", json=card, headers=auth(flow["leader"]["token"])).status_code == 200


def test_submission_listings_are_not_public(api, flow):
    assert api.get("/api/submissions/").status_code == 401
    assert api.get("/api/submissions/", headers=auth(flow["leader"]["token"])).status_code == 403
    sid = flow["submissions"]["team"]
    assert api.patch(f"/api/submissions/{sid}/status", json={"status": "Winner"}).status_code == 401
    assert api.patch(f"/api/submissions/{sid}/status", json={"status": "Winner"},
                     headers=auth(flow["leader"]["token"])).status_code in (403, 404)


def test_judging_side_routes_need_owner_or_assigned_judge(api, flow):
    sid = flow["submissions"]["team"]
    body = {"submission_id": sid, "scores": [{"rubric_id": "x", "score": 10}]}
    assert api.post("/api/judging/evaluate", json=body).status_code == 401
    assert api.post("/api/judging/evaluate", json=body, headers=auth(flow["leader"]["token"])).status_code == 403
    assert api.get(f"/api/judging/judge/assigned/{flow['leader']['user']['user_id']}").status_code == 401


def test_admin_header_alone_is_not_admin(api, db):
    spoof = {"X-Admin-Email": SUPER_ADMIN_EMAIL}
    r = api.post("/api/admin/restrict-student", json={"email": "x@flowtest.studlyf.dev"}, headers=spoof)
    assert r.status_code == 403, r.text
    impostor = new_account(api, db, "student")
    r = api.post("/api/admin/restrict-student", json={"email": "x@flowtest.studlyf.dev"},
                 headers={**spoof, **auth(impostor["token"])})
    assert r.status_code == 403, r.text


def test_cart_belongs_to_its_user(api, flow):
    victim = flow["leader"]["user"]["user_id"]
    assert api.post(f"/api/cart/{victim}/add", json={"course_id": "c1"}).status_code == 401
    assert api.post(f"/api/checkout/{victim}").status_code == 401
    assert api.delete(f"/api/cart/{victim}/clear", headers=auth(flow["solo"]["token"])).status_code == 403


def test_unsigned_payment_webhooks_are_rejected(api):
    payload = json.dumps({"payload": {"payment": {"entity": {"notes": {"institution_id": "x", "plan_id": "pro"}}}}})
    r = api.post("/api/v1/institution/hackathon/razorpay-webhook", content=payload, headers={"Content-Type": "application/json"})
    assert r.status_code in (400, 503), r.text
    r = api.post("/api/v1/institution/hackathon/stripe-webhook", content=payload, headers={"Content-Type": "application/json"})
    assert r.status_code in (400, 503), r.text


def test_password_guessing_is_rate_limited_per_account(api, db):
    from conftest import unique_email
    target = new_account(api, db, "student", email=unique_email("target"))
    codes = [api.post("/api/auth/login", json={"email": target["email"], "password": f"Wrong#{i}x"}).status_code
             for i in range(22)]
    assert 429 in codes, codes          # limited, and answered as 429 (not a 500)
    assert 500 not in codes, codes
    assert codes[0] == 401
