"""Demo mode: the STUDLYF API on a temporary in-memory database, filled with demo accounts.

No MongoDB or .env needed. Everything is lost when you stop it. Started by ./demo.sh at the repo root.
Never use this for real data."""
import os
import sys
import time

os.environ["REQUIRE_EMAIL_VERIFICATION"] = "off"
os.environ["MOCK_PORT"] = os.environ.get("DEMO_API_PORT", "8000")
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
os.chdir(os.path.dirname(os.path.dirname(HERE)))  # services/api, so `import main` works
import httpx  # noqa: E402
import mockmongo as mp  # noqa: E402

mp.start_server()
db = mp.SHARED[mp.DB_NAME]
B = f"http://127.0.0.1:{os.environ['MOCK_PORT']}"
PW = "Demo#Pass2026"
c = httpx.Client(base_url=B, timeout=30, trust_env=False)


def account(email, name, role="student", **extra):
    r = c.post("/api/auth/signup", json={"email": email, "password": PW, "full_name": name, "role": role, **extra})
    assert r.status_code == 200, r.text
    # Demo accounts skip the first-login setup; sign up a new account to see onboarding
    db.users.update_one({"email": email}, {"$set": {"email_verified": True, "onboarding_completed_at": "2026-12-01T00:00:00+00:00"}})
    r = c.post("/api/auth/login", json={"email": email, "password": PW})
    assert r.status_code == 200, r.text
    c.cookies.clear()
    return {"Authorization": f"Bearer {r.json()['access_token']}"}, r.json()["user"]["user_id"]


BUILDERS = [
    ("asha@demo.studlyf.dev", "Asha Reddy", "CBIT Hyderabad", "2027", "asha-builds",
     dict(commits=412, prs_total=31, prs_merged=24, prs_merged_external=9, original_repos=11, stars=87, active_weeks_90d=11, account_age_days=900,
          languages=[{"name": "TypeScript", "share": 48}, {"name": "Python", "share": 30}, {"name": "Go", "share": 22}], frameworks=[{"name": "react", "repos": 5}, {"name": "fastapi", "repos": 2}],
          top_repos=[{"name": "campus-queue", "url": "https://github.com/asha-builds/campus-queue", "stars": 54, "language": "TypeScript", "description": "Realtime canteen queue for 4,000 students"}]),
     dict(solved_easy=180, solved_medium=210, solved_hard=44, solved_total=434, contest_rating=1874, contests=22, languages=[{"name": "Python3", "solved": 300}, {"name": "C++", "solved": 134}]),
     True),
    ("rohan@demo.studlyf.dev", "Rohan Das", "VNR VJIET", "2026", "rohandas",
     dict(commits=150, prs_total=8, prs_merged=6, prs_merged_external=1, original_repos=5, stars=12, active_weeks_90d=6, account_age_days=500,
          languages=[{"name": "Java", "share": 60}, {"name": "Kotlin", "share": 40}], frameworks=[{"name": "android", "repos": 3}]),
     None, False),
    ("zara@demo.studlyf.dev", "Zara Khan", "IIIT Hyderabad", "2027", "zarak",
     dict(commits=820, prs_total=64, prs_merged=51, prs_merged_external=22, original_repos=14, stars=230, active_weeks_90d=13, account_age_days=1200,
          languages=[{"name": "Rust", "share": 45}, {"name": "TypeScript", "share": 35}, {"name": "Python", "share": 20}], frameworks=[{"name": "react", "repos": 4}, {"name": "docker", "repos": 3}]),
     dict(solved_easy=120, solved_medium=260, solved_hard=90, solved_total=470, contest_rating=2105, contests=35, languages=[{"name": "C++", "solved": 470}]),
     True),
]

tokens = {}
for email, name, college, year, gh, gh_stats, lc_stats, verified in BUILDERS:
    h, uid = account(email, name, college_name=college, graduation_year=year)
    tokens[email] = (h, uid)
    c.put("/api/v1/me/talent-visibility", json={"hrDiscoverable": True}, headers=h)
    c.put("/api/v1/proof/me/accounts", json={"github": gh, **({"leetcode": gh + "_lc"} if lc_stats else {}), "linkedin": f"linkedin.com/in/{gh}"}, headers=h)
    sets = {"stats.github": {"handle": gh, "bio": "", "fetched_at": "2026-12-01T00:00:00+00:00", **gh_stats}}
    if lc_stats:
        sets["stats.leetcode"] = {"handle": gh + "_lc", "fetched_at": "2026-12-01T00:00:00+00:00", **lc_stats}
    if verified:
        sets["accounts.github.verified"] = True
        if lc_stats:
            sets["accounts.leetcode.verified"] = True
    db.proof_profiles.update_one({"user_id": uid}, {"$set": sets})
    db.learner_profiles.update_one({"user_id": uid}, {"$set": {
        "firstName": name.split()[0], "lastName": name.split()[1], "careerGoal": "Ship products people use every day",
        "bio": "I build web apps and tools for my campus and open source projects every week.",
        "skills": ["React", "TypeScript", "Python"],
        "projects": [{"title": "Campus Queue", "description": "Realtime queue for the canteen that thousands of students use every single day", "link": f"https://github.com/{gh}/campus-queue"}],
    }})
    c.get("/api/v1/proof/me", headers=h)

# Asha prints a card
h, _ = tokens["asha@demo.studlyf.dev"]
card = c.post("/api/v1/proof/me/card", headers=h).json()
print("CARD", card.get("card_id"), flush=True)
if "card_id" not in card:
    print("READY", flush=True)
    while True:
        time.sleep(3600)

rh, _ = account("rita@demo.studlyf.dev", "Rita Menon", role="recruiter", institution_name="Acme Robotics")
c.patch("/api/v1/hire/me/org", json={"website": "acme-robotics.example", "about": "We build warehouse robots in Hyderabad. Small team, real hardware, fast shipping."}, headers=rh)
job = c.post("/api/v1/hire/jobs", json={
    "title": "Frontend Engineer Intern", "type": "internship", "workplace": "hybrid", "location": "Hyderabad", "pay": "₹35,000/month",
    "description": "Build the dashboards our robot operators use all day.\n\nYou'll ship React + TypeScript to production in your first week, pair with our robotics team, and own the fleet map.",
    "stacks": "React, TypeScript", "questions": [{"text": "Link one thing you shipped", "required": True}],
}, headers=rh).json()["job"]
c.post("/api/v1/hire/jobs", json={"title": "Backend Engineer (Go)", "type": "full_time", "workplace": "onsite", "location": "Hyderabad",
                                  "pay": "₹14–18 LPA", "description": "Own the fleet API.", "stacks": "Go, PostgreSQL"}, headers=rh)
for email, stage in (("asha@demo.studlyf.dev", "interview"), ("zara@demo.studlyf.dev", "screening"), ("rohan@demo.studlyf.dev", "applied")):
    bh, _ = tokens[email]
    qid = job["questions"][0]["id"]
    c.post(f"/api/v1/jobs/{job['job_id']}/apply", json={"answers": {qid: "https://github.com/demo/shipped"}, "note": "Excited about robots!"}, headers=bh)
apps = c.get(f"/api/v1/hire/jobs/{job['job_id']}/applicants", headers=rh).json()["applicants"]
for a in apps:
    stage = {"Asha Reddy": "interview", "Zara Khan": "screening"}.get(a["candidate"]["name"])
    if stage:
        c.patch(f"/api/v1/hire/applications/{a['application_id']}", json={"stage": stage, "rating": 4}, headers=rh)
c.post(f"/api/v1/hire/talent/{tokens['zara@demo.studlyf.dev'][1]}/reach-out", json={"message": "Loved your Rust PRs. Chat?", "role_title": "Backend Engineer (Go)"}, headers=rh)
print("JOB", job["job_id"], flush=True)
print("READY", flush=True)
print(f"""
STUDLYF demo API is running on {B}
Demo logins (password for all: {PW}):
  Builder   asha@demo.studlyf.dev   (also zara@ and rohan@)
  Recruiter rita@demo.studlyf.dev
""", flush=True)
while True:
    time.sleep(3600)
