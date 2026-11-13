"""Step 6: the organizer publishes results; the leaderboard shows; certificates generate and the public verify link works."""
from conftest import auth


def test_results_are_hidden_until_published(api, flow):
    assert api.get(f"/api/results/{flow['event_id']}").status_code == 404


def test_organizer_reviews_ranked_results(api, flow):
    r = api.get(f"/api/v1/organizer/events/{flow['event_id']}/results", headers=auth(flow["organizer"]["token"]))
    assert r.status_code == 200, r.text
    rows = r.json().get("results") or r.json().get("rows") or r.json().get("rankings")
    assert rows, r.json()
    assert (rows[0].get("team_name") or rows[0].get("name")) == "Team Alpha", rows


def test_only_the_organizer_can_publish(api, flow):
    for who in ("leader", "rival"):
        r = api.post(f"/api/v1/organizer/events/{flow['event_id']}/results/publish", headers=auth(flow[who]["token"]))
        assert r.status_code == 403, (who, r.text)


def test_organizer_publishes_results_once(api, flow):
    r = api.post(f"/api/v1/organizer/events/{flow['event_id']}/results/publish", headers=auth(flow["organizer"]["token"]))
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "success"
    again = api.post(f"/api/v1/organizer/events/{flow['event_id']}/results/publish", headers=auth(flow["organizer"]["token"]))
    assert again.json()["status"] == "already_published"


def test_public_leaderboard_shows_rankings_without_ids(api, flow):
    r = api.get(f"/api/results/{flow['event_id']}")
    assert r.status_code == 200, r.text
    results = r.json()["results"]
    assert [row["team_name"] for row in results][:1] == ["Team Alpha"]
    text = r.text
    assert flow["leader"]["user"]["user_id"] not in text and flow["team_id"] not in text


def test_organizer_leaderboard(api, flow):
    r = api.get(f"/api/v1/institution/leaderboard/{flow['event_id']}", headers=auth(flow["organizer"]["token"]))
    assert r.status_code == 200, r.text


def test_certificates_issue_for_ranked_entries(api, db, flow):
    r = api.post(f"/api/v1/institution/events/{flow['event_id']}/certificates/issue-ranked",
                 json={"limit": 10, "send_email": False}, headers=auth(flow["organizer"]["token"]))
    assert r.status_code == 200, r.text
    certs = list(db.event_certificates.find({"event_id": flow["event_id"]}))
    assert certs, r.json()
    leader_cert = next((c for c in certs if c.get("user_id") == flow["leader"]["user"]["user_id"]), certs[0])
    flow["certificate_id"] = leader_cert.get("certificate_id") or leader_cert.get("credential_id") or str(leader_cert["_id"])


def test_builder_cannot_issue_certificates(api, flow):
    r = api.post(f"/api/v1/institution/events/{flow['event_id']}/certificates/issue-ranked",
                 json={"limit": 10, "send_email": False}, headers=auth(flow["leader"]["token"]))
    assert r.status_code == 403, r.text


def test_public_certificate_verification(api, flow):
    r = api.get(f"/api/v1/institution/verify-certificate/{flow['certificate_id']}")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["valid"] is True and body["status"] == "VALIDATED", body
    assert body["event_title"] == "Flow Hack 2026"
    assert api.get("/api/v1/institution/verify-certificate/CERT-0000-NOPE").status_code == 404


def test_only_the_owner_can_revoke_or_clear(api, flow):
    body = {"certificate_id": flow["certificate_id"], "event_id": flow["event_id"]}
    r = api.post("/api/v1/institution/certificates/revoke", json=body, headers=auth(flow["rival"]["token"]))
    assert r.status_code == 403, r.text
    r = api.delete("/api/v1/institution/certificates/clear", params={"event_id": flow["event_id"]}, headers=auth(flow["rival"]["token"]))
    assert r.status_code == 403, r.text


def test_revoked_certificate_no_longer_verifies(api, flow):
    body = {"certificate_id": flow["certificate_id"], "event_id": flow["event_id"]}
    r = api.post("/api/v1/institution/certificates/revoke", json=body, headers=auth(flow["organizer"]["token"]))
    assert r.status_code == 200, r.text
    v = api.get(f"/api/v1/institution/verify-certificate/{flow['certificate_id']}").json()
    assert v["valid"] is False and v["status"] == "REVOKED", v


def test_standings_are_public_after_publishing(api, flow):
    # pages/events/Leaderboard.tsx reads /api/judging/leaderboard (legacy pipeline, empty here) and
    # falls back to the institution leaderboard, which publishing fills
    r = api.get(f"/api/v1/institution/leaderboard/{flow['event_id']}")
    assert r.status_code == 200 and r.json(), r.text[:200]
    assert (r.json()[0].get("team_name") or r.json()[0].get("name")) == "Team Alpha"
    assert "@" not in r.text, "public standings must not expose emails"


def test_hackathon_page_stays_public_after_results(api, flow):
    """Publishing sets the event to ENDED; builders still need its page for results and certificates."""
    r = api.get(f"/api/v1/events/{flow['event_id']}", headers=auth(flow["leader"]["token"]))
    assert r.status_code == 200, r.text
    assert api.get(f"/api/v1/events/{flow['event_id']}").status_code == 200
