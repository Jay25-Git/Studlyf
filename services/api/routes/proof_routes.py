"""
Proof profile: a builder's linked GitHub / LeetCode / Codeforces / LinkedIn, their builder score
(0-1000) and shareable proof cards ("receipts").

Collections
  proof_profiles  {user_id, accounts: {site: {handle, verified, verified_at}}, codes: {site: code},
                   stats: {site: {...summary, fetched_at}}, linkedin, updated_at}
  builder_scores  {user_id, total, judged, git_score, completeness, stacks, stack_keys, summary, name, ...}
                  one row per builder, read by the recruiter talent search
  proof_cards     {card_id, user_id, snapshot, issued_at, revoked}

Unverified accounts are shown with their numbers but earn 0 points: anyone could type someone else's handle.
"""
from __future__ import annotations

import logging
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Body, Depends, HTTPException

from auth_institution import get_auth_user
from db import db, users_col, sdl_projects_col
from routes.talent_routes import _profile_projects, _sdl_project, is_builder_role
from services import builder_dashboard_service as bd
from services import dev_stats_service as ds
from services import proof_score_service as ps

logger = logging.getLogger("proof_routes")

router = APIRouter(prefix="/api/v1/proof", tags=["Proof profile"])

proof_profiles_col = db["proof_profiles"]
builder_scores_col = db["builder_scores"]
proof_cards_col = db["proof_cards"]
community_posts_col = db["community_posts"]

SITES = ("github", "leetcode", "codeforces")
REFRESH_COOLDOWN = timedelta(minutes=10)
VERIFY_COOLDOWN = timedelta(seconds=30)
STATS_MAX_AGE = timedelta(hours=24)
CARD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

_indexes_ready = False


async def ensure_indexes():
    global _indexes_ready
    if _indexes_ready:
        return
    try:
        await proof_profiles_col.create_index("user_id", unique=True)
        await builder_scores_col.create_index("user_id", unique=True)
        await builder_scores_col.create_index([("total", -1)])
        await builder_scores_col.create_index("stack_keys")
        await proof_cards_col.create_index("card_id", unique=True)
        await proof_cards_col.create_index([("user_id", 1), ("issued_at", -1)])
        _indexes_ready = True
    except Exception as e:  # never fatal: the app works without them, only slower
        logger.warning(f"proof index setup: {e}")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(d: Optional[datetime] = None) -> str:
    return (d or _now()).isoformat()


def _parse(v) -> Optional[datetime]:
    if not v:
        return None
    try:
        d = datetime.fromisoformat(str(v).replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def _uid(user: dict) -> str:
    uid = str(user.get("user_id") or "")
    if not uid:
        raise HTTPException(status_code=401, detail="Log in first")
    return uid


def _builder_only(user: dict):
    if not is_builder_role(user.get("role")):
        raise HTTPException(status_code=403, detail="Proof profiles are for builder accounts")


async def _proof_doc(user_id: str) -> dict:
    doc = await proof_profiles_col.find_one({"user_id": user_id}, {"_id": 0})
    return doc or {"user_id": user_id, "accounts": {}, "codes": {}, "stats": {}, "linkedin": None}


def _code_for(doc: dict, site: str) -> str:
    code = (doc.get("codes") or {}).get(site)
    return code or f"studlyf-{secrets.token_hex(3)}"


# ── Score ─────────────────────────────────────────────────────────────────────

async def _upvotes(user_id: str) -> int:
    rows = await community_posts_col.aggregate([
        {"$match": {"author_id": user_id}},
        {"$group": {"_id": None, "n": {"$sum": "$upvotes"}}},
    ]).to_list(length=1)
    return int(rows[0]["n"]) if rows else 0


async def recompute(user_id: str) -> dict:
    """Recompute and store one builder's score. Returns the score dict."""
    from routes.builder_dashboard_routes import _profile_state

    state = await _profile_state(user_id)
    profile = state["profile"]
    proof = await _proof_doc(user_id)
    accounts = proof.get("accounts") or {}
    stats = proof.get("stats") or {}
    sdl_docs = [d async for d in sdl_projects_col.find({"owner_id": user_id}).sort("created_at", -1).limit(50)]
    projects = _profile_projects(profile) + [_sdl_project(d) for d in sdl_docs]

    def verified(site):
        return bool((accounts.get(site) or {}).get("verified"))

    completeness = int((state.get("completeness") or {}).get("score") or 0)
    score = ps.builder_score(
        evaluations=state.get("evaluations") or [],
        gh=stats.get("github"), gh_verified=verified("github"),
        lc=stats.get("leetcode"), lc_verified=verified("leetcode"),
        cf=stats.get("codeforces"), cf_verified=verified("codeforces"),
        projects=projects, is_real_project=bd._real_project,
        skills_detailed=state.get("skills_detailed") or [],
        upvotes=await _upvotes(user_id), completeness=completeness, accounts=accounts,
    )
    score["completeness"] = state.get("completeness")

    user = await users_col.find_one({"user_id": user_id}, {"_id": 0, "full_name": 1, "college_name": 1,
                                                          "graduation_year": 1, "role": 1}) or {}
    name = f"{profile.get('firstName') or ''} {profile.get('lastName') or ''}".strip() or user.get("full_name") or "Builder"
    edu = profile.get("education") if isinstance(profile.get("education"), dict) else {}
    gh = stats.get("github") or {}
    lc = stats.get("leetcode") or {}
    cf = stats.get("codeforces") or {}
    row = {
        "user_id": user_id,
        "name": name,
        "college": user.get("college_name") or edu.get("institution"),
        "graduation_year": user.get("graduation_year"),
        "headline": profile.get("careerGoal") or profile.get("preferredRole") or "",
        "avatar_url": gh.get("avatar_url"),
        "total": score["total"],
        "judged": score["judged"],
        "git_score": score["git_score"],
        "completeness": completeness,
        "summary": score["summary"],
        "stacks": [s["name"] for s in score["stacks"]],
        "stack_keys": [s["name"].lower() for s in score["stacks"]],
        "github": {k: gh.get(k) for k in ("handle", "commits", "prs_total", "prs_merged", "prs_merged_external", "stars", "original_repos")} if gh else None,
        "leetcode": {k: lc.get(k) for k in ("handle", "solved_total", "contest_rating")} if lc else None,
        "codeforces": {k: cf.get(k) for k in ("handle", "rating", "max_rating", "rank")} if cf else None,
        "verified": {s: verified(s) for s in SITES},
        "linkedin": proof.get("linkedin"),
        "hackathons": [
            {k: e.get(k) for k in ("title", "rank", "total", "award", "points")}
            for e in score["buckets"]["hackathons"]["events"][:5]
        ],
        "discoverable": profile.get("hrDiscoverable") is True and profile.get("searchStatus") != "closed",
        "is_builder": is_builder_role(user.get("role")) and bool(user),
        "computed_at": _iso(),
    }
    await ensure_indexes()
    await builder_scores_col.update_one({"user_id": user_id}, {"$set": row}, upsert=True)
    return score


# ── Builder endpoints ─────────────────────────────────────────────────────────

def _public_accounts(doc: dict) -> dict:
    out = {}
    stats = doc.get("stats") or {}
    for site in SITES:
        acc = (doc.get("accounts") or {}).get(site) or {}
        s = stats.get(site)
        out[site] = {
            "handle": acc.get("handle"),
            "verified": bool(acc.get("verified")),
            "verified_at": acc.get("verified_at"),
            "code": (doc.get("codes") or {}).get(site),
            "stats": s,
            "fetched_at": (s or {}).get("fetched_at"),
            "error": acc.get("last_error"),
        }
    out["linkedin"] = {"url": doc.get("linkedin"), "verified": False}
    return out


async def _latest_card(user_id: str) -> Optional[dict]:
    doc = await proof_cards_col.find_one({"user_id": user_id, "revoked": {"$ne": True}}, {"_id": 0, "card_id": 1, "issued_at": 1},
                                         sort=[("issued_at", -1)])
    return doc


@router.get("/me")
async def my_proof(user: dict = Depends(get_auth_user)):
    uid = _uid(user)
    _builder_only(user)
    doc = await _proof_doc(uid)
    try:
        score = await recompute(uid)
    except Exception:
        logger.exception("proof recompute failed")
        raise HTTPException(status_code=500, detail="Could not work out your score right now")
    return {"accounts": _public_accounts(doc), "score": score, "card": await _latest_card(uid)}


@router.put("/me/accounts")
async def set_accounts(data: dict = Body(...), user: dict = Depends(get_auth_user)):
    """Set or clear handles. Changing a handle drops its verification and old stats."""
    uid = _uid(user)
    _builder_only(user)
    doc = await _proof_doc(uid)
    accounts = dict(doc.get("accounts") or {})
    stats = dict(doc.get("stats") or {})
    codes = dict(doc.get("codes") or {})
    sets: dict = {}
    for site in SITES:
        if site not in data:
            continue
        raw = str(data.get(site) or "").strip()
        if not raw:
            accounts.pop(site, None)
            stats.pop(site, None)
            continue
        handle = ds.PARSERS[site](raw)
        if not handle:
            raise HTTPException(status_code=400, detail=f"That doesn't look like a {ds.SITE_LABELS[site]} username.")
        old = accounts.get(site) or {}
        if (old.get("handle") or "").lower() != handle.lower():
            accounts[site] = {"handle": handle, "verified": False, "verified_at": None}
            stats.pop(site, None)
        codes[site] = _code_for(doc, site)
    if "linkedin" in data:
        raw = str(data.get("linkedin") or "").strip()
        if raw and not ds.parse_linkedin_url(raw):
            raise HTTPException(status_code=400, detail="Use your public LinkedIn profile link, like https://www.linkedin.com/in/your-name")
        sets["linkedin"] = ds.parse_linkedin_url(raw) if raw else None
    sets.update({"user_id": uid, "accounts": accounts, "stats": stats, "codes": codes, "updated_at": _iso()})
    await ensure_indexes()
    await proof_profiles_col.update_one({"user_id": uid}, {"$set": sets}, upsert=True)

    # Keep the regular profile's link fields filled, so profile completeness counts them
    prof_sets = {}
    profile = await db["learner_profiles"].find_one({"user_id": uid}, {"_id": 0, "github": 1, "linkedin": 1}) or {}
    if accounts.get("github") and not profile.get("github"):
        prof_sets["github"] = f"https://github.com/{accounts['github']['handle']}"
    if sets.get("linkedin") and not profile.get("linkedin"):
        prof_sets["linkedin"] = sets["linkedin"]
    if prof_sets:
        await db["learner_profiles"].update_one({"user_id": uid}, {"$set": prof_sets}, upsert=True)
    return {"accounts": _public_accounts(await _proof_doc(uid))}


async def _fetch_site(uid: str, doc: dict, site: str, cooldown: timedelta) -> dict:
    acc = (doc.get("accounts") or {}).get(site) or {}
    handle = acc.get("handle")
    if not handle:
        raise HTTPException(status_code=400, detail=f"Add your {ds.SITE_LABELS[site]} username first.")
    last = _parse(acc.get("last_fetch_at"))
    if last and _now() - last < cooldown:
        wait = int((cooldown - (_now() - last)).total_seconds() // 60) + 1
        raise HTTPException(status_code=429, detail=f"{ds.SITE_LABELS[site]} was refreshed a moment ago. Try again in {wait} min.")
    await proof_profiles_col.update_one({"user_id": uid}, {"$set": {f"accounts.{site}.last_fetch_at": _iso()}})
    try:
        stats = await ds.FETCHERS[site](handle)
    except ds.DevStatsError as e:
        await proof_profiles_col.update_one({"user_id": uid}, {"$set": {f"accounts.{site}.last_error": str(e)}})
        raise HTTPException(status_code=e.status if e.status in (400, 404, 429) else 502, detail=str(e))
    except Exception:
        logger.exception("fetch %s failed", site)
        raise HTTPException(status_code=502, detail=f"Couldn't reach {ds.SITE_LABELS[site]}. Try again later.")
    stats["fetched_at"] = _iso()
    await proof_profiles_col.update_one(
        {"user_id": uid}, {"$set": {f"stats.{site}": stats}, "$unset": {f"accounts.{site}.last_error": ""}})
    return stats


@router.post("/me/refresh")
async def refresh(data: dict = Body(default={}), user: dict = Depends(get_auth_user)):
    """Fetch fresh stats for one site ({"site": "github"}) or every connected site."""
    uid = _uid(user)
    _builder_only(user)
    doc = await _proof_doc(uid)
    wanted = [data.get("site")] if data.get("site") else [s for s in SITES if (doc.get("accounts") or {}).get(s)]
    if not wanted:
        raise HTTPException(status_code=400, detail="Connect GitHub, LeetCode or Codeforces first.")
    errors = {}
    for site in wanted:
        if site not in SITES:
            raise HTTPException(status_code=400, detail="Unknown site")
        try:
            await _fetch_site(uid, doc, site, REFRESH_COOLDOWN)
        except HTTPException as e:
            if len(wanted) == 1:
                raise
            errors[site] = e.detail
    score = await recompute(uid)
    return {"accounts": _public_accounts(await _proof_doc(uid)), "score": score, "errors": errors}


@router.post("/me/verify/{site}")
async def verify(site: str, user: dict = Depends(get_auth_user)):
    """Checks that the builder's code appears in the account's public profile (bio / about / name)."""
    uid = _uid(user)
    _builder_only(user)
    if site not in SITES:
        raise HTTPException(status_code=404, detail="Unknown site")
    doc = await _proof_doc(uid)
    code = (doc.get("codes") or {}).get(site)
    stats = await _fetch_site(uid, doc, site, VERIFY_COOLDOWN)
    if not ds.code_in_profile(site, stats, code):
        where = {"github": "your GitHub bio", "leetcode": "the Summary on your LeetCode profile",
                 "codeforces": "your Codeforces first or last name"}[site]
        await recompute(uid)
        raise HTTPException(status_code=400, detail=f"We couldn't find {code} in {where}. Save it there, wait a minute, and try again.")
    # One verified owner per account: if someone else had verified this handle, theirs is dropped
    handle = (doc.get("accounts") or {}).get(site, {}).get("handle")
    await proof_profiles_col.update_many(
        {"user_id": {"$ne": uid}, f"accounts.{site}.handle": {"$regex": f"^{re.escape(handle)}$", "$options": "i"}},
        {"$set": {f"accounts.{site}.verified": False}},
    )
    await proof_profiles_col.update_one({"user_id": uid}, {"$set": {f"accounts.{site}.verified": True,
                                                                     f"accounts.{site}.verified_at": _iso()}})
    score = await recompute(uid)
    return {"accounts": _public_accounts(await _proof_doc(uid)), "score": score}


# ── Proof cards ───────────────────────────────────────────────────────────────

def _card_id() -> str:
    raw = "".join(secrets.choice(CARD_ALPHABET) for _ in range(8))
    return f"SL-{raw[:4]}-{raw[4:]}"


def card_snapshot(row: dict, score: dict) -> dict:
    """What a card shows. Frozen at issue time; never includes email or phone."""
    hack = score["buckets"]["hackathons"]
    return {
        "name": row.get("name"),
        "college": row.get("college"),
        "graduation_year": row.get("graduation_year"),
        "headline": row.get("headline"),
        "total": score["total"],
        "max": score["max"],
        "judged": score["judged"],
        "git_score": score["git_score"],
        "completeness": row.get("completeness"),
        "summary": score["summary"],
        "stacks": [{"name": s["name"], "level": s["level"], "sources": s["sources"]} for s in score["stacks"][:6]],
        "hackathons": [
            {"title": e.get("title"), "rank": e.get("rank"), "total": e.get("total"), "award": e.get("award"),
             "points": e.get("points")}
            for e in hack["events"][:4]
        ],
        "github": row.get("github"),
        "leetcode": row.get("leetcode"),
        "codeforces": row.get("codeforces"),
        "verified": row.get("verified"),
        "linkedin": row.get("linkedin"),
    }


@router.post("/me/card")
async def issue_card(user: dict = Depends(get_auth_user)):
    """Issue a new proof card from the current numbers. Older cards stay valid as earlier snapshots."""
    uid = _uid(user)
    _builder_only(user)
    score = await recompute(uid)
    row = await builder_scores_col.find_one({"user_id": uid}, {"_id": 0}) or {}
    await ensure_indexes()
    for _ in range(5):
        card_id = _card_id()
        if not await proof_cards_col.find_one({"card_id": card_id}, {"_id": 1}):
            break
    doc = {"card_id": card_id, "user_id": uid, "snapshot": card_snapshot(row, score), "issued_at": _iso(), "revoked": False}
    await proof_cards_col.insert_one(dict(doc))
    doc.pop("user_id", None)
    return doc


@router.get("/me/cards")
async def my_cards(user: dict = Depends(get_auth_user)):
    uid = _uid(user)
    cards = [c async for c in proof_cards_col.find({"user_id": uid}, {"_id": 0, "user_id": 0}).sort("issued_at", -1).limit(20)]
    return {"cards": cards}


@router.delete("/me/card/{card_id}")
async def revoke_card(card_id: str, user: dict = Depends(get_auth_user)):
    uid = _uid(user)
    res = await proof_cards_col.update_one({"card_id": card_id.upper(), "user_id": uid}, {"$set": {"revoked": True}})
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="Card not found")
    return {"card_id": card_id.upper(), "revoked": True}


@router.get("/card/{card_id}")
async def public_card(card_id: str):
    """Public: anyone with the card ID can view and verify it (like a certificate)."""
    doc = await proof_cards_col.find_one({"card_id": card_id.strip().upper()}, {"_id": 0, "user_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="No proof card with that ID")
    if doc.get("revoked"):
        return {"card_id": doc["card_id"], "revoked": True, "issued_at": doc.get("issued_at")}
    return doc


@router.get("/leaderboard")
async def leaderboard(limit: int = 50):
    """Top builders by score. Only builders who chose to be discoverable, and only builder accounts."""
    limit = max(1, min(100, int(limit or 50)))
    rows = [r async for r in builder_scores_col.find(
        {"discoverable": True, "is_builder": True, "$or": [{"judged": True}, {"completeness": {"$gte": 60}, "total": {"$gt": 0}}]},
        {"_id": 0, "user_id": 1, "name": 1, "college": 1, "total": 1, "judged": 1, "git_score": 1, "stacks": 1, "summary": 1, "avatar_url": 1},
    ).sort("total", -1).limit(limit)]
    for i, r in enumerate(rows):
        r["rank"] = i + 1
        r["stacks"] = (r.get("stacks") or [])[:4]
    return {"builders": rows}
