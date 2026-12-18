"""
Builder onboarding: a short guided setup after signup that fills the profile, then issues the
builder's first proof card.

Steps (each saved on its own, so a builder can stop and come back):
  basics   name, college + degree + graduation year, a few lines about themselves
  skills   3+ skills they actually use
  project  one real project with a link; its tech becomes evidence for those skills
  links    GitHub / LeetCode / Codeforces / LinkedIn / portfolio (at least one)
  goals    preferred role, availability, recruiter visibility

A step counts as done by the same rules as profile completeness (builder_dashboard_service), so the
setup and the profile meter always agree. users.onboarding_completed_at marks the setup finished.
Builders whose profile was already mostly complete are marked done on their first check, so existing
accounts are never pushed through it.
"""
from __future__ import annotations

import asyncio
import logging
import re
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Body, Depends, HTTPException

from auth_institution import get_auth_user
from db import db, users_col
from routes.builder_dashboard_routes import _profile_state
from routes.talent_routes import is_builder_role
from routes import proof_routes
from services import builder_dashboard_service as bd
from services import talent_service as ts

logger = logging.getLogger("onboarding")

router = APIRouter(prefix="/api/v1/me/onboarding", tags=["Onboarding"])

profiles_col = db["learner_profiles"]

STEPS = ("basics", "skills", "project", "links", "goals")
# completeness sections each step is responsible for
STEP_SECTIONS = {
    "basics": ("basic", "background"),
    "skills": ("skills",),
    "project": ("projects", "evidence"),
    "links": ("links",),
    "goals": ("preferences",),
}
# Profiles at or above this were filled in before onboarding existed: don't send them through it
ALREADY_SET_UP = 70
MAX_SKILLS = 20


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _uid(user: dict) -> str:
    uid = str(user.get("user_id") or "")
    if not uid:
        raise HTTPException(status_code=401, detail="Log in first")
    return uid


def _clean(value, limit: int = 300) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip()[:limit]


def _skill_name(s) -> str:
    return _clean(s.get("name") if isinstance(s, dict) else s, 60)


def _steps_done(completeness: dict) -> dict:
    done = {s["key"]: s["done"] for s in completeness.get("sections") or []}
    return {step: all(done.get(k, False) for k in keys) for step, keys in STEP_SECTIONS.items()}


def _hints(completeness: dict) -> dict:
    """First unmet hint per step, so the UI can say what's still missing."""
    by_key = {s["key"]: s for s in completeness.get("sections") or []}
    out = {}
    for step, keys in STEP_SECTIONS.items():
        missing = [by_key[k]["hint"] for k in keys if k in by_key and not by_key[k]["done"]]
        out[step] = missing[0] if missing else None
    return out


async def _status(user: dict) -> dict:
    uid = _uid(user)
    account = await users_col.find_one({"user_id": uid}, {"_id": 0, "onboarding_completed_at": 1, "role": 1,
                                                          "full_name": 1, "college_name": 1, "graduation_year": 1})
    account = account or {}
    builder = is_builder_role(account.get("role") if account else user.get("role"))
    if not builder:
        return {"required": False, "completed": True, "builder": False}

    state = await _profile_state(uid)
    completeness = state["completeness"]
    completed_at = account.get("onboarding_completed_at")
    if not completed_at and completeness.get("score", 0) >= ALREADY_SET_UP:
        completed_at = _now()
        await users_col.update_one({"user_id": uid}, {"$set": {"onboarding_completed_at": completed_at,
                                                               "onboarding_auto": True}})

    profile = state["profile"]
    edu = profile.get("education") if isinstance(profile.get("education"), dict) else {}
    proof = await proof_routes._proof_doc(uid)
    accounts = proof.get("accounts") or {}
    full = _clean(account.get("full_name"), 120)
    first = profile.get("firstName") or (full.split(" ")[0] if full else "")
    last = profile.get("lastName") or (" ".join(full.split(" ")[1:]) if full else "")

    project = None
    idx = profile.get("onboardingProjectIndex")
    projects = profile.get("projects") if isinstance(profile.get("projects"), list) else []
    if isinstance(idx, int) and 0 <= idx < len(projects) and isinstance(projects[idx], dict):
        p = projects[idx]
        project = {"title": p.get("title") or "", "description": p.get("description") or "",
                   "link": p.get("link") or "", "tech": p.get("tags") or []}

    steps = _steps_done(completeness)
    return {
        "required": not completed_at,
        "completed": bool(completed_at),
        "builder": True,
        "completed_at": completed_at,
        "score": completeness.get("score", 0),
        "steps": steps,
        "hints": _hints(completeness),
        "ready": all(steps.values()),
        "card": await proof_routes._latest_card(uid),
        "prefill": {
            "firstName": first,
            "lastName": last,
            "college": edu.get("institution") or account.get("college_name") or "",
            "degree": edu.get("degree") or "",
            "graduationYear": str(edu.get("endYear") or account.get("graduation_year") or ""),
            "bio": profile.get("bio") or "",
            "skills": state["skills"],
            "project": project,
            "github": (accounts.get("github") or {}).get("handle") or "",
            "leetcode": (accounts.get("leetcode") or {}).get("handle") or "",
            "codeforces": (accounts.get("codeforces") or {}).get("handle") or "",
            "linkedin": proof.get("linkedin") or profile.get("linkedin") or "",
            "portfolio": profile.get("portfolio") or "",
            "preferredRole": profile.get("preferredRole") or "",
            "availability": profile.get("availability") or "",
            "hrDiscoverable": profile.get("hrDiscoverable") is True,
        },
        "options": {"availability": list(ts.AVAILABILITY_VALUES)},
    }


@router.get("")
async def onboarding_status(user: dict = Depends(get_auth_user)):
    try:
        return await _status(user)
    except HTTPException:
        raise
    except Exception:
        logger.exception("onboarding status failed")
        raise HTTPException(status_code=500, detail="Could not load your setup right now")


# ── step savers ──────────────────────────────────────────────────────────────

async def _save_basics(uid: str, data: dict):
    first, last = _clean(data.get("firstName"), 60), _clean(data.get("lastName"), 60)
    college, degree = _clean(data.get("college"), 120), _clean(data.get("degree"), 80)
    year = _clean(data.get("graduationYear"), 4)
    bio = _clean(data.get("bio"), 600)
    if not bd._real_name(first):
        raise HTTPException(status_code=400, detail="Enter your first name.")
    if not bd._real_value(college):
        raise HTTPException(status_code=400, detail="Enter your college or university.")
    if not bd._real_degree(degree):
        raise HTTPException(status_code=400, detail="Enter your degree, like B.Tech CSE.")
    if year and not re.fullmatch(r"(19|20)\d\d", year):
        raise HTTPException(status_code=400, detail="Graduation year should look like 2027.")
    if not bd.meaningful(bio, 8, 5):
        raise HTTPException(status_code=400, detail="Write at least a couple of lines about yourself (8+ words).")

    profile = await profiles_col.find_one({"user_id": uid}, {"_id": 0, "education": 1}) or {}
    edu = dict(profile.get("education") if isinstance(profile.get("education"), dict) else {})
    edu.update({"institution": college, "degree": degree})
    if year:
        edu["endYear"] = year
    await profiles_col.update_one({"user_id": uid}, {"$set": {
        "user_id": uid, "firstName": first, "lastName": last, "education": edu, "bio": bio, "updated_at": _now(),
    }}, upsert=True)
    core = {"full_name": f"{first} {last}".strip(), "college_name": college}
    if year:
        core["graduation_year"] = year
    await users_col.update_one({"user_id": uid}, {"$set": core})


async def _save_skills(uid: str, data: dict):
    raw = data.get("skills")
    if not isinstance(raw, list):
        raise HTTPException(status_code=400, detail="Pick your skills.")
    names, seen = [], set()
    for s in raw:
        name = _skill_name(s)
        if name and name.lower() not in seen and bd._real_skill(name):
            seen.add(name.lower())
            names.append(name)
    if len(names) < 3:
        raise HTTPException(status_code=400, detail="Add at least 3 skills you actually use.")
    names = names[:MAX_SKILLS]
    profile = await profiles_col.find_one({"user_id": uid}, {"_id": 0, "skills": 1}) or {}
    existing = {(_skill_name(s) or "").lower(): s for s in profile.get("skills") or [] if _skill_name(s)}
    # keep proficiency/years the builder set on the profile page
    skills = [existing.get(n.lower()) if isinstance(existing.get(n.lower()), dict)
              else {"name": n, "proficiency": "Intermediate", "years": ""} for n in names]
    await profiles_col.update_one({"user_id": uid}, {"$set": {"user_id": uid, "skills": skills, "updated_at": _now()}},
                                  upsert=True)


async def _save_project(uid: str, data: dict):
    title = _clean(data.get("title"), 120)
    description = _clean(data.get("description"), 1500)
    link = _clean(data.get("link"), 300)
    tech = [t for t in (_skill_name(t) for t in (data.get("tech") or []) if isinstance(t, str)) if t][:12]
    if not bd._real_value(title):
        raise HTTPException(status_code=400, detail="Give your project a name.")
    if not bd.meaningful(description, 8, 5):
        raise HTTPException(status_code=400, detail="Describe the project in a sentence or two (8+ words): what it does and what you built.")
    if link and not re.match(r"^https?://", link, re.I):
        link = "https://" + link
    if not bd.plausible_url(link):
        raise HTTPException(status_code=400, detail="Add a GitHub repo or live demo link for the project.")
    if not tech:
        raise HTTPException(status_code=400, detail="Pick the skills you used on this project.")

    profile = await profiles_col.find_one({"user_id": uid}, {"_id": 0, "projects": 1, "onboardingProjectIndex": 1,
                                                             "skillEvidence": 1, "skills": 1}) or {}
    projects = list(profile.get("projects") if isinstance(profile.get("projects"), list) else [])
    entry = {"title": title, "description": description, "link": link, "tags": tech}
    idx = profile.get("onboardingProjectIndex")
    if isinstance(idx, int) and 0 <= idx < len(projects):
        old = projects[idx] if isinstance(projects[idx], dict) else {}
        projects[idx] = {**old, **entry}
    else:
        projects.append(entry)
        idx = len(projects) - 1

    # The project is evidence for every one of the builder's skills it used
    ref = {"type": "project", "ref_id": f"profile-{idx}", "title": title}
    skill_names = {(_skill_name(s) or "").lower(): _skill_name(s) for s in profile.get("skills") or [] if _skill_name(s)}
    if len({t.lower() for t in tech} & set(skill_names)) < min(2, len(skill_names) or 2):
        raise HTTPException(status_code=400, detail="Pick at least 2 of your skills that you used on this project.")
    evidence = [e for e in profile.get("skillEvidence") or [] if isinstance(e, dict) and e.get("skill")]
    by_skill = {str(e["skill"]).lower(): e for e in evidence}
    for t in tech:
        name = skill_names.get(t.lower())
        if not name:
            continue
        e = by_skill.get(name.lower())
        if not e:
            e = {"skill": name, "links": []}
            evidence.append(e)
            by_skill[name.lower()] = e
        links = [l for l in e.get("links") or [] if isinstance(l, dict) and l.get("ref_id") != ref["ref_id"]]
        e["links"] = (links + [ref])[: ts.MAX_EVIDENCE_LINKS]
    await profiles_col.update_one({"user_id": uid}, {"$set": {
        "user_id": uid, "projects": projects, "onboardingProjectIndex": idx,
        "skillEvidence": evidence[: ts.MAX_SKILL_EVIDENCE], "updated_at": _now(),
    }}, upsert=True)


async def _save_links(uid: str, user: dict, data: dict):
    handles = {k: _clean(data.get(k), 200) for k in ("github", "leetcode", "codeforces", "linkedin")}
    portfolio = _clean(data.get("portfolio"), 300)
    if portfolio and not re.match(r"^https?://", portfolio, re.I):
        portfolio = "https://" + portfolio
    if portfolio and not bd.plausible_url(portfolio):
        raise HTTPException(status_code=400, detail="That portfolio link doesn't look right.")
    if not (handles["github"] or handles["linkedin"] or portfolio):
        raise HTTPException(status_code=400, detail="Add at least your GitHub, LinkedIn or a portfolio link.")
    # Same validation, verification codes and stats handling as the Proof page
    await proof_routes.set_accounts(handles, user)
    sets = {"user_id": uid, "portfolio": portfolio, "updated_at": _now()}
    if handles["github"]:
        doc = await proof_routes._proof_doc(uid)
        gh = (doc.get("accounts") or {}).get("github") or {}
        if gh.get("handle"):
            sets["github"] = f"https://github.com/{gh['handle']}"
    if handles["linkedin"]:
        doc = await proof_routes._proof_doc(uid)
        if doc.get("linkedin"):
            sets["linkedin"] = doc["linkedin"]
    await profiles_col.update_one({"user_id": uid}, {"$set": sets}, upsert=True)


async def _save_goals(uid: str, data: dict):
    role = _clean(data.get("preferredRole"), 80)
    availability = _clean(data.get("availability"), 40)
    if not bd.meaningful(role, 1, 1):
        raise HTTPException(status_code=400, detail="What role are you aiming for? For example: Frontend developer.")
    if availability not in ts.AVAILABILITY_VALUES:
        raise HTTPException(status_code=400, detail="Pick when you're available.")
    sets = {"user_id": uid, "preferredRole": role, "availability": availability, "updated_at": _now()}
    if isinstance(data.get("hrDiscoverable"), bool):
        sets["hrDiscoverable"] = data["hrDiscoverable"]
        sets["openToOpportunities"] = data["hrDiscoverable"]
    await profiles_col.update_one({"user_id": uid}, {"$set": sets}, upsert=True)


@router.put("/{step}")
async def save_step(step: str, data: dict = Body(...), user: dict = Depends(get_auth_user)):
    uid = _uid(user)
    if step not in STEPS:
        raise HTTPException(status_code=404, detail="Unknown setup step")
    if not is_builder_role(user.get("role")):
        raise HTTPException(status_code=403, detail="Setup is for builder accounts")
    try:
        if step == "basics":
            await _save_basics(uid, data)
        elif step == "skills":
            await _save_skills(uid, data)
        elif step == "project":
            await _save_project(uid, data)
        elif step == "links":
            await _save_links(uid, user, data)
        else:
            await _save_goals(uid, data)
    except HTTPException:
        raise
    except Exception:
        logger.exception("onboarding step %s failed", step)
        raise HTTPException(status_code=500, detail="Could not save that step. Try again.")
    return await _status(user)


async def _fetch_missing_stats(uid: str, timeout: float = 12.0):
    """Pull GitHub / LeetCode / Codeforces numbers for linked accounts that have none yet, so the
    first card isn't empty. Best effort: a slow or failing site never blocks finishing setup."""
    doc = await proof_routes._proof_doc(uid)
    sites = [s for s in proof_routes.SITES
             if ((doc.get("accounts") or {}).get(s) or {}).get("handle") and not (doc.get("stats") or {}).get(s)]

    async def one(site):
        try:
            await proof_routes._fetch_site(uid, doc, site, timedelta(0))
        except Exception as e:  # HTTPException from bad handles, network errors
            logger.info("onboarding: %s stats not fetched (%s)", site, getattr(e, "detail", e))

    if sites:
        try:
            await asyncio.wait_for(asyncio.gather(*(one(s) for s in sites)), timeout)
        except asyncio.TimeoutError:
            logger.info("onboarding: stats fetch timed out for %s", sites)


@router.post("/complete")
async def complete(user: dict = Depends(get_auth_user)):
    """Finish setup and issue the builder's first proof card."""
    uid = _uid(user)
    if not is_builder_role(user.get("role")):
        raise HTTPException(status_code=403, detail="Setup is for builder accounts")
    status = await _status(user)
    missing = [s for s, ok in status["steps"].items() if not ok]
    if missing:
        first = missing[0]
        raise HTTPException(status_code=400, detail=status["hints"].get(first) or f"Finish the {first} step first.")
    await _fetch_missing_stats(uid)
    # A fresh card, so it shows the profile they just finished
    card = await proof_routes.issue_card(user)
    if not status.get("completed_at") or status.get("required"):
        await users_col.update_one({"user_id": uid}, {"$set": {"onboarding_completed_at": _now()},
                                                      "$unset": {"onboarding_auto": ""}})
    return {"completed": True, "card": card}
