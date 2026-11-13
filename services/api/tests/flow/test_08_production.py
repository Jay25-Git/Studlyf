"""Step 4: storage and process behaviour that matters in production."""
import time

from conftest import auth
from test_04_submission import DECK


def test_teamless_submissions_in_one_stage_do_not_collide(db, flow):
    """The unique per-team index must ignore documents without a team (it used to index nulls)."""
    rows = [{"event_id": flow["event_id"], "stage_id": "stage_index_probe", "user_id": f"probe-{i}", "team_id": None,
             "data": {}} for i in range(2)]
    try:
        db.submission_data.insert_many(rows)
    finally:
        db.submission_data.delete_many({"stage_id": "stage_index_probe"})


def test_registration_uploads_are_stored_in_the_database(api, flow):
    files = {"file": ("resume.pdf", b"%PDF-1.4 flow test resume", "application/pdf")}
    r = api.post("/api/v1/registration/upload", files=files, headers=auth(flow["solo"]["token"]))
    assert r.status_code == 200, r.text
    url = r.json()["url"]
    assert "/api/v1/registration/files/" in url and "/uploads/" not in url
    path = url[url.index("/api/"):]
    got = api.get(path)
    assert got.status_code == 200 and got.content == b"%PDF-1.4 flow test resume"
    assert api.get("/api/v1/registration/files/not-a-real-key").status_code == 404


def test_certificate_downloads_without_local_files(api, flow):
    r = api.get(f"/api/v1/institution/download-certificate/{flow['certificate_id']}")
    assert r.status_code == 200, r.text[:200]
    assert r.headers["content-type"].split(";")[0] in ("application/pdf", "text/html")


def test_background_jobs_run_in_exactly_one_worker(db):
    deadline = time.time() + 40
    lease = None
    while time.time() < deadline:
        lease = db.leases.find_one({"_id": "background_jobs"})
        if lease:
            break
        time.sleep(2)
    assert lease and lease.get("owner"), "no worker took the background-jobs lease"
    assert db.leases.count_documents({}) == 1


def test_project_files_are_stored_in_the_database(api, db, flow):
    sid = flow["submissions"]["team"]
    deck = db.submission_data.find_one({"_id": __import__("bson").ObjectId(sid)})["data"]["deck"]
    assert deck.get("gridfs_key") and not deck.get("storage_key"), deck
    url = f"/api/v1/institution/events/{flow['event_id']}/stage-submissions/{sid}/file/deck"
    r = api.get(url, headers=auth(flow["organizer"]["token"]))
    assert r.status_code == 200 and r.content == DECK, r.text[:200]
    assert api.get(url, headers=auth(flow["rival"]["token"])).status_code == 403
