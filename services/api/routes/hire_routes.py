"""
STUDLYF Hire: the recruiter side. Jobs, an applicant pipeline, talent search over builder scores,
outreach and email to candidates, metered with credits.

Recruiter accounts sign up with role "recruiter" and a company name; the hiring org is created on
first visit. Builders' email addresses are never shown to recruiters: every email goes out through
STUDLYF (VERIFIED_DOMAIN_EMAIL, e.g. contact@studlyf.in) and replies come back through the app.

Collections
  hire_orgs          {org_id, name, website, about, owner_user_id, members, plan, credits, usage: {YYYY-MM: {...}}}
  hire_ledger        {org_id, delta, kind, ref, balance_after, at, note}
  hire_credit_requests {request_id, org_id, pack, credits, amount_inr, status, at}
  jobs               {job_id, org_id, org_name, title, type, location, workplace, pay, description, stacks,
                      questions, min_score, status, applicants, created_by, created_at, updated_at}
  job_applications   {application_id, job_id, org_id, user_id, answers, note, stage, history, snapshot,
                      rating, recruiter_notes, created_at, updated_at}
  hire_emails        {email_id, org_id, user_id, application_id, subject, body, cost, sent, at}

Pricing (see docs/hr-pricing.md; every number can be changed with an env var):
  Free plan: unlimited jobs and applicants, HIRE_FREE_EMAILS emails and HIRE_FREE_REACH_OUTS
  talent reach-outs each month. Beyond that, an email costs HIRE_EMAIL_COST credits and a
  reach-out HIRE_REACH_OUT_COST credits. Credits are sold in packs; until a payment gateway is
  connected, a pack request notifies STUDLYF and an admin grants the credits after payment.
"""
from __future__ import annotations

import logging
import os
import re
import secrets
import uuid
from datetime import datetime, timezone
from html import escape
from typing import Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query

from auth_institution import get_auth_user
from db import db, users_col
from notification_service import notification_service
from routes import talent_routes as tr
from routes.proof_routes import builder_scores_col, proof_profiles_col, proof_cards_col, recompute
from services import talent_service as ts

logger = logging.getLogger("hire_routes")

router = APIRouter(prefix="/api/v1/hire", tags=["Hire (recruiters)"])
jobs_router = APIRouter(prefix="/api/v1/jobs", tags=["Jobs (builders)"])

orgs_col = db["hire_orgs"]
ledger_col = db["hire_ledger"]
credit_requests_col = db["hire_credit_requests"]
jobs_col = db["jobs"]
applications_col = db["job_applications"]
emails_col = db["hire_emails"]

RECRUITER_ROLES = {"recruiter", "hr", "hiring_partner"}
ADMIN_ROLES = {"admin", "super_admin"}
STAGES = ["applied", "screening", "interview", "offer", "hired", "rejected"]
BUILDER_STAGE_LABEL = {"applied": "Applied", "screening": "In review", "interview": "Interview", "offer": "Offer",
                       "hired": "Hired", "rejected": "Not selected"}
JOB_TYPES = {"full_time": "Full-time", "internship": "Internship", "part_time": "Part-time", "contract": "Contract"}
WORKPLACES = {"remote": "Remote", "hybrid": "Hybrid", "onsite": "On-site"}
MAX = {"title": 120, "location": 120, "description": 8000, "pay": 120, "question": 300, "answer": 3000,
       "note": 2000, "subject": 150, "body": 5000, "name": 120, "website": 300, "about": 1000}


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, str(default)))
    except ValueError:
        return default


def pricing() -> dict:
    return {
        "free_emails": _env_int("HIRE_FREE_EMAILS", 100),
        "free_reach_outs": _env_int("HIRE_FREE_REACH_OUTS", 10),
        "email_cost": _env_int("HIRE_EMAIL_COST", 1),
        "reach_out_cost": _env_int("HIRE_REACH_OUT_COST", 10),
        "packs": [
            {"key": "starter", "credits": 500, "amount_inr": 999, "label": "Starter"},
            {"key": "growth", "credits": 3000, "amount_inr": 4999, "label": "Growth"},
            {"key": "scale", "credits": 10000, "amount_inr": 12999, "label": "Scale"},
        ],
        "credit_value_note": "1 credit is about ₹2 in the Starter pack. Emails to your own applicants use 1 credit after the free allowance.",
    }


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso() -> str:
    return _now().isoformat()


def _month() -> str:
    return _now().strftime("%Y-%m")


def _text(data: dict, key: str, required: bool = False, default: str = "") -> str:
    value = data.get(key)
    value = default if value is None else str(value).strip()
    if required and not value:
        raise HTTPException(status_code=400, detail=f"{key.replace('_', ' ').capitalize()} is required")
    if len(value) > MAX.get(key, 500):
        raise HTTPException(status_code=400, detail=f"{key.replace('_', ' ').capitalize()} is too long (max {MAX.get(key, 500)})")
    return value


def _role(user: dict) -> str:
    return str(user.get("role") or "").strip().lower()


async def ensure_indexes():
    try:
        await orgs_col.create_index("org_id", unique=True)
        await orgs_col.create_index("members")
        await jobs_col.create_index("job_id", unique=True)
        await jobs_col.create_index([("status", 1), ("created_at", -1)])
        await jobs_col.create_index("org_id")
        await applications_col.create_index("application_id", unique=True)
        await applications_col.create_index([("job_id", 1), ("user_id", 1)], unique=True)
        await applications_col.create_index("user_id")
        await ledger_col.create_index([("org_id", 1), ("at", -1)])
    except Exception as e:
        logger.warning(f"hire index setup: {e}")


# ── Org + credits ─────────────────────────────────────────────────────────────

async def recruiter_org(user: dict = Depends(get_auth_user)) -> dict:
    """The caller's hiring org, created on first use. Only recruiter (or admin) accounts."""
    role = _role(user)
    if role not in RECRUITER_ROLES | ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="STUDLYF Hire is for recruiter accounts. Sign up as a hiring team.")
    uid = str(user.get("user_id") or "")
    org = await orgs_col.find_one({"members": uid}, {"_id": 0})
    if org:
        return {**org, "_user": user}
    await ensure_indexes()
    u = await users_col.find_one({"user_id": uid}, {"_id": 0, "full_name": 1, "company_name": 1, "institution_name": 1}) or {}
    name = u.get("company_name") or u.get("institution_name") or f"{u.get('full_name') or 'My'}'s team"
    org = {
        "org_id": str(uuid.uuid4()), "name": name[:MAX["name"]], "website": "", "about": "",
        "owner_user_id": uid, "members": [uid], "plan": "free", "credits": 0, "usage": {},
        "created_at": _iso(),
    }
    await orgs_col.insert_one(dict(org))
    return {**org, "_user": user}


def _org_public(org: dict) -> dict:
    p = pricing()
    usage = (org.get("usage") or {}).get(_month(), {})
    return {
        "org_id": org["org_id"], "name": org.get("name"), "website": org.get("website"), "about": org.get("about"),
        "plan": org.get("plan", "free"), "credits": int(org.get("credits") or 0),
        "usage": {
            "month": _month(),
            "emails": int(usage.get("emails") or 0), "free_emails": p["free_emails"],
            "reach_outs": int(usage.get("reach_outs") or 0), "free_reach_outs": p["free_reach_outs"],
            "credits_spent": int(usage.get("credits_spent") or 0),
        },
    }


async def charge(org: dict, kind: str, ref: str) -> int:
    """Use the monthly free allowance first, then credits. Returns credits charged; 402 if short."""
    p = pricing()
    free_key, cost = ("emails", p["email_cost"]) if kind == "email" else ("reach_outs", p["reach_out_cost"])
    free_limit = p["free_emails"] if kind == "email" else p["free_reach_outs"]
    month = _month()
    org_id = org["org_id"]
    # Free allowance: atomic increment only while under the limit
    res = await orgs_col.update_one(
        {"org_id": org_id, "$or": [{f"usage.{month}.{free_key}": {"$lt": free_limit}},
                                   {f"usage.{month}.{free_key}": {"$exists": False}}]},
        {"$inc": {f"usage.{month}.{free_key}": 1}},
    )
    if res.modified_count:
        return 0
    res = await orgs_col.update_one(
        {"org_id": org_id, "credits": {"$gte": cost}},
        {"$inc": {"credits": -cost, f"usage.{month}.{free_key}": 1, f"usage.{month}.credits_spent": cost}},
    )
    if not res.modified_count:
        what = "emails" if kind == "email" else "reach-outs"
        raise HTTPException(status_code=402, detail=f"You've used this month's free {what}. Buy credits to keep going ({cost} credit{'s' if cost != 1 else ''} each).")
    after = await orgs_col.find_one({"org_id": org_id}, {"_id": 0, "credits": 1}) or {}
    await ledger_col.insert_one({"org_id": org_id, "delta": -cost, "kind": kind, "ref": ref,
                                 "balance_after": int(after.get("credits") or 0), "at": _iso()})
    return cost


async def refund(org: dict, kind: str, ref: str, cost: int):
    """Undo a charge() made moments ago: give back the allowance it used, and any credits."""
    month, free_key = _month(), "emails" if kind == "email" else "reach_outs"
    await orgs_col.update_one({"org_id": org["org_id"], f"usage.{month}.{free_key}": {"$gt": 0}},
                              {"$inc": {f"usage.{month}.{free_key}": -1}})
    if cost <= 0:
        return
    await orgs_col.update_one({"org_id": org["org_id"]}, {"$inc": {"credits": cost, f"usage.{month}.credits_spent": -cost}})
    await ledger_col.insert_one({"org_id": org["org_id"], "delta": cost, "kind": f"{kind}_refund", "ref": ref, "at": _iso()})


@router.get("/me")
async def hire_me(org: dict = Depends(recruiter_org)):
    jobs = await jobs_col.count_documents({"org_id": org["org_id"], "status": "open"})
    apps = await applications_col.count_documents({"org_id": org["org_id"]})
    new_apps = await applications_col.count_documents({"org_id": org["org_id"], "stage": "applied"})
    return {"org": _org_public(org), "pricing": pricing(), "counts": {"open_jobs": jobs, "applicants": apps, "new": new_apps},
            "user": {"name": org["_user"].get("full_name") or org["_user"].get("name"), "email": org["_user"].get("email")}}


@router.patch("/me/org")
async def update_org(data: dict = Body(...), org: dict = Depends(recruiter_org)):
    sets = {}
    if "name" in data:
        sets["name"] = _text(data, "name", required=True)
    if "website" in data:
        site = _text(data, "website")
        if site and not re.match(r"^https?://", site):
            site = "https://" + site
        sets["website"] = site
    if "about" in data:
        sets["about"] = _text(data, "about")
    if sets:
        await orgs_col.update_one({"org_id": org["org_id"]}, {"$set": sets})
        await jobs_col.update_many({"org_id": org["org_id"]}, {"$set": {"org_name": sets.get("name", org.get("name"))}})
    return {"org": _org_public({**org, **sets})}


@router.get("/me/ledger")
async def my_ledger(org: dict = Depends(recruiter_org)):
    rows = [r async for r in ledger_col.find({"org_id": org["org_id"]}, {"_id": 0, "org_id": 0}).sort("at", -1).limit(100)]
    requests = [r async for r in credit_requests_col.find({"org_id": org["org_id"]}, {"_id": 0, "org_id": 0}).sort("at", -1).limit(20)]
    return {"ledger": rows, "requests": requests}


@router.post("/me/credits/request")
async def request_credits(data: dict = Body(...), org: dict = Depends(recruiter_org)):
    """Ask for a credit pack. No money moves here: STUDLYF gets notified and grants credits after payment."""
    pack = next((p for p in pricing()["packs"] if p["key"] == data.get("pack")), None)
    if not pack:
        raise HTTPException(status_code=400, detail="Pick a credit pack")
    req = {"request_id": str(uuid.uuid4()), "org_id": org["org_id"], "org_name": org.get("name"), "pack": pack["key"],
           "credits": pack["credits"], "amount_inr": pack["amount_inr"], "status": "pending",
           "requested_by": org["_user"].get("email"), "at": _iso()}
    await credit_requests_col.insert_one(dict(req))
    support = (os.getenv("SUPPORT_EMAIL") or os.getenv("VERIFIED_DOMAIN_EMAIL") or "").strip()
    if support:
        try:
            from services.email_service import send_notification_email
            await send_notification_email(
                support, f"Credit request: {org.get('name')} wants {pack['label']}",
                _plain_email("Credit pack requested",
                             f"<p><b>{escape(org.get('name') or '')}</b> asked for the <b>{pack['label']}</b> pack "
                             f"({pack['credits']} credits, ₹{pack['amount_inr']}).</p><p>Requested by {escape(req['requested_by'] or '')}. "
                             f"Org ID: {org['org_id']}</p>"),
            )
        except Exception:
            logger.exception("credit request email failed")
    req.pop("org_id", None)
    return {"request": req}


@router.post("/admin/grant")
async def admin_grant(data: dict = Body(...), user: dict = Depends(get_auth_user)):
    """Super admin: add credits to an org (after a payment) and close the matching request."""
    if _role(user) not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="Admins only")
    org_id = str(data.get("org_id") or "")
    try:
        credits = int(data.get("credits"))
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="credits must be a number")
    if not org_id or not (-100000 <= credits <= 100000) or credits == 0:
        raise HTTPException(status_code=400, detail="org_id and a non-zero credits amount are required")
    res = await orgs_col.update_one({"org_id": org_id}, {"$inc": {"credits": credits}})
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="Org not found")
    after = await orgs_col.find_one({"org_id": org_id}, {"_id": 0, "credits": 1})
    await ledger_col.insert_one({"org_id": org_id, "delta": credits, "kind": "grant", "ref": data.get("request_id"),
                                 "note": str(data.get("note") or "")[:200], "by": user.get("email"),
                                 "balance_after": int(after.get("credits") or 0), "at": _iso()})
    if data.get("request_id"):
        await credit_requests_col.update_one({"request_id": data["request_id"]}, {"$set": {"status": "granted", "granted_at": _iso()}})
    return {"org_id": org_id, "credits": int(after.get("credits") or 0)}


@router.get("/admin/credit-requests")
async def admin_credit_requests(user: dict = Depends(get_auth_user)):
    if _role(user) not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="Admins only")
    return {"requests": [r async for r in credit_requests_col.find({}, {"_id": 0}).sort("at", -1).limit(100)]}


# ── Email ─────────────────────────────────────────────────────────────────────

def _plain_email(title: str, body_html: str, footer: str = "") -> str:
    """Clean white email (matches the Hire UI), not the purple marketing template."""
    return f"""<html><body style="margin:0;padding:24px 12px;background:#f8fafc;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid #e2e8f0;border-radius:8px">
<tr><td style="padding:20px 24px;border-bottom:1px solid #e2e8f0;font-weight:700;letter-spacing:-0.2px">STUDLYF</td></tr>
<tr><td style="padding:24px"><h2 style="margin:0 0 12px;font-size:18px;font-weight:600">{escape(title)}</h2>
<div style="font-size:14px;line-height:1.6;color:#334155">{body_html}</div></td></tr>
<tr><td style="padding:14px 24px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8">{footer or 'Sent through STUDLYF. Your email address is never shared with recruiters.'}</td></tr>
</table></td></tr></table></body></html>"""


def _body_html(text: str) -> str:
    return "".join(f"<p style=\"margin:0 0 10px\">{escape(p)}</p>" for p in re.split(r"\n{2,}", text.strip()) if p.strip()).replace("\n", "<br>")


async def _send_to_builder(user_id: str, subject: str, html: str) -> bool:
    u = await users_col.find_one({"user_id": user_id}, {"_id": 0, "email": 1})
    if not u or not u.get("email"):
        return False
    try:
        from services.email_service import send_notification_email
        return bool(await send_notification_email(u["email"], subject, html))
    except Exception:
        logger.exception("email to builder failed")
        return False


# ── Jobs (recruiter) ──────────────────────────────────────────────────────────

def _clean_job(data: dict, partial: bool = False) -> dict:
    out = {}
    if not partial or "title" in data:
        out["title"] = _text(data, "title", required=True)
    if not partial or "type" in data:
        t = str(data.get("type") or "full_time")
        if t not in JOB_TYPES:
            raise HTTPException(status_code=400, detail="Pick a job type")
        out["type"] = t
    if not partial or "workplace" in data:
        w = str(data.get("workplace") or "onsite")
        if w not in WORKPLACES:
            raise HTTPException(status_code=400, detail="Pick remote, hybrid or on-site")
        out["workplace"] = w
    for key in ("location", "pay", "description"):
        if not partial or key in data:
            out[key] = _text(data, key, required=(key == "description"))
    if not partial or "stacks" in data:
        stacks = data.get("stacks") or []
        if isinstance(stacks, str):
            stacks = [s for s in re.split(r"[,\n]", stacks)]
        stacks = [str(s).strip()[:40] for s in stacks if str(s).strip()][:12]
        out["stacks"] = stacks
        out["stack_keys"] = [s.lower() for s in stacks]
    if not partial or "questions" in data:
        qs = []
        for i, q in enumerate((data.get("questions") or [])[:8]):
            text = str((q or {}).get("text") if isinstance(q, dict) else q or "").strip()
            if not text:
                continue
            if len(text) > MAX["question"]:
                raise HTTPException(status_code=400, detail="A question is too long (max 300)")
            qs.append({"id": (q.get("id") if isinstance(q, dict) and q.get("id") else f"q{i + 1}"), "text": text,
                       "required": bool(q.get("required")) if isinstance(q, dict) else False})
        out["questions"] = qs
    if not partial or "min_score" in data:
        try:
            out["min_score"] = max(0, min(1000, int(data.get("min_score") or 0)))
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="Minimum score must be a number 0-1000")
    if not partial or "status" in data:
        st = str(data.get("status") or "open")
        if st not in ("open", "closed", "draft"):
            raise HTTPException(status_code=400, detail="Status must be open, closed or draft")
        out["status"] = st
    return out


async def _stage_counts(job_ids: list) -> dict:
    counts: dict = {}
    if not job_ids:
        return counts
    async for a in applications_col.find({"job_id": {"$in": job_ids}}, {"_id": 0, "job_id": 1, "stage": 1}):
        c = counts.setdefault(a["job_id"], {s: 0 for s in STAGES})
        c[a.get("stage") or "applied"] = c.get(a.get("stage") or "applied", 0) + 1
    return counts


@router.get("/jobs")
async def list_my_jobs(org: dict = Depends(recruiter_org)):
    jobs = [j async for j in jobs_col.find({"org_id": org["org_id"]}, {"_id": 0}).sort("created_at", -1).limit(200)]
    counts = await _stage_counts([j["job_id"] for j in jobs])
    for j in jobs:
        j["stage_counts"] = counts.get(j["job_id"], {s: 0 for s in STAGES})
        j["applicants"] = sum(j["stage_counts"].values())
    return {"jobs": jobs}


@router.post("/jobs")
async def create_job(data: dict = Body(...), org: dict = Depends(recruiter_org)):
    job = _clean_job(data)
    job.update({"job_id": secrets.token_urlsafe(6).replace("-", "x").replace("_", "y"), "org_id": org["org_id"],
                "org_name": org.get("name"), "created_by": org["_user"].get("user_id"), "created_at": _iso(),
                "updated_at": _iso()})
    await ensure_indexes()
    await jobs_col.insert_one(dict(job))
    return {"job": job}


async def _my_job(job_id: str, org: dict) -> dict:
    job = await jobs_col.find_one({"job_id": job_id, "org_id": org["org_id"]}, {"_id": 0})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@router.get("/jobs/{job_id}")
async def get_my_job(job_id: str, org: dict = Depends(recruiter_org)):
    job = await _my_job(job_id, org)
    job["stage_counts"] = (await _stage_counts([job_id])).get(job_id, {s: 0 for s in STAGES})
    return {"job": job}


@router.patch("/jobs/{job_id}")
async def update_job(job_id: str, data: dict = Body(...), org: dict = Depends(recruiter_org)):
    await _my_job(job_id, org)
    sets = _clean_job(data, partial=True)
    sets["updated_at"] = _iso()
    await jobs_col.update_one({"job_id": job_id}, {"$set": sets})
    return {"job": await _my_job(job_id, org)}


async def _candidate_rows(user_ids: list) -> dict:
    rows = {}
    async for r in builder_scores_col.find({"user_id": {"$in": user_ids}}, {"_id": 0}):
        rows[r["user_id"]] = r
    return rows


def _candidate_card(row: Optional[dict], snapshot: Optional[dict] = None) -> dict:
    r = row or {}
    snap = snapshot or {}
    return {
        "user_id": r.get("user_id"),
        "name": r.get("name") or snap.get("name") or "Builder",
        "college": r.get("college"), "graduation_year": r.get("graduation_year"), "headline": r.get("headline"),
        "avatar_url": r.get("avatar_url"),
        "score": r.get("total", snap.get("total", 0)), "judged": r.get("judged", False),
        "git_score": r.get("git_score", 0), "completeness": r.get("completeness", 0),
        "stacks": (r.get("stacks") or [])[:6], "verified": r.get("verified") or {},
        "github": r.get("github"), "leetcode": r.get("leetcode"), "codeforces": r.get("codeforces"),
        "hackathons": r.get("hackathons") or [], "summary": r.get("summary") or [], "linkedin": r.get("linkedin"),
    }


@router.get("/jobs/{job_id}/applicants")
async def job_applicants(job_id: str, stage: Optional[str] = None, org: dict = Depends(recruiter_org)):
    await _my_job(job_id, org)
    q = {"job_id": job_id}
    if stage:
        if stage not in STAGES:
            raise HTTPException(status_code=400, detail="Unknown stage")
        q["stage"] = stage
    apps = [a async for a in applications_col.find(q, {"_id": 0}).sort("created_at", -1).limit(1000)]
    rows = await _candidate_rows([a["user_id"] for a in apps])
    out = []
    for a in apps:
        out.append({
            "application_id": a["application_id"], "stage": a.get("stage", "applied"), "created_at": a.get("created_at"),
            "answers": a.get("answers") or {}, "note": a.get("note") or "", "rating": a.get("rating"),
            "recruiter_notes": a.get("recruiter_notes") or "", "history": a.get("history") or [],
            "card_id": (a.get("snapshot") or {}).get("card_id"),
            "candidate": _candidate_card(rows.get(a["user_id"]), a.get("snapshot")),
        })
    return {"applicants": out, "stages": STAGES}


@router.patch("/applications/{application_id}")
async def update_application(application_id: str, data: dict = Body(...), org: dict = Depends(recruiter_org)):
    app = await applications_col.find_one({"application_id": application_id, "org_id": org["org_id"]}, {"_id": 0})
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")
    sets, push = {"updated_at": _iso()}, None
    if "stage" in data:
        stage = str(data["stage"])
        if stage not in STAGES:
            raise HTTPException(status_code=400, detail="Unknown stage")
        if stage != app.get("stage"):
            sets["stage"] = stage
            push = {"stage": stage, "at": _iso(), "by": org["_user"].get("user_id")}
    if "rating" in data:
        r = data.get("rating")
        if r is not None and (not isinstance(r, int) or not 1 <= r <= 5):
            raise HTTPException(status_code=400, detail="Rating is 1-5")
        sets["rating"] = r
    if "recruiter_notes" in data:
        sets["recruiter_notes"] = str(data.get("recruiter_notes") or "")[:MAX["note"]]
    update = {"$set": sets}
    if push:
        update["$push"] = {"history": push}
    await applications_col.update_one({"application_id": application_id}, update)
    if push:
        job = await jobs_col.find_one({"job_id": app["job_id"]}, {"_id": 0, "title": 1, "org_name": 1}) or {}
        try:
            await notification_service.create_notification(
                app["user_id"], "job_application_update", "Application update",
                f"{tr._plain(job.get('org_name'))}: your application for {tr._plain(job.get('title'))} is now '{BUILDER_STAGE_LABEL[sets['stage']]}'.",
                metadata={"job_id": app["job_id"], "application_id": application_id},
            )
        except Exception:
            logger.exception("stage notification failed")
    return {"application_id": application_id, **{k: v for k, v in sets.items() if k != "updated_at"}}


@router.post("/applications/{application_id}/email")
async def email_applicant(application_id: str, data: dict = Body(...), org: dict = Depends(recruiter_org)):
    app = await applications_col.find_one({"application_id": application_id, "org_id": org["org_id"]}, {"_id": 0})
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")
    subject, body = _text(data, "subject", required=True), _text(data, "body", required=True)
    return await _send_metered_email(org, app["user_id"], subject, body, application_id=application_id)


@router.post("/jobs/{job_id}/email")
async def email_stage(job_id: str, data: dict = Body(...), org: dict = Depends(recruiter_org)):
    """Email everyone in one stage of a job (e.g. all 'interview' candidates). Each email is metered."""
    await _my_job(job_id, org)
    stage = str(data.get("stage") or "")
    if stage not in STAGES:
        raise HTTPException(status_code=400, detail="Pick a stage")
    subject, body = _text(data, "subject", required=True), _text(data, "body", required=True)
    apps = [a async for a in applications_col.find({"job_id": job_id, "stage": stage}, {"_id": 0, "user_id": 1, "application_id": 1})]
    sent, failed, stopped = 0, 0, None
    for a in apps:
        try:
            await _send_metered_email(org, a["user_id"], subject, body, application_id=a["application_id"])
            sent += 1
        except HTTPException as e:
            if e.status_code == 402:
                stopped = e.detail
                break
            if e.status_code != 502:
                raise
            failed += 1  # one bad address shouldn't stop the rest
            if not sent and failed >= 3:
                break  # delivery is down, not one bad address
    if failed and not sent:
        raise HTTPException(status_code=502, detail="The emails couldn't be sent. You weren't charged; try again later.")
    return {"sent": sent, "failed": failed, "total": len(apps), "stopped": stopped, "org": _org_public(await orgs_col.find_one({"org_id": org["org_id"]}, {"_id": 0}))}


async def _send_metered_email(org: dict, user_id: str, subject: str, body: str, application_id: Optional[str] = None) -> dict:
    email_id = str(uuid.uuid4())
    cost = await charge(org, "email", email_id)
    sender = org["_user"].get("full_name") or "The hiring team"
    html = _plain_email(subject, _body_html(body) + f"<p style=\"margin:16px 0 0;color:#64748b\">{escape(sender)}, {escape(org.get('name') or '')}</p>",
                        footer=f"{escape(org.get('name') or 'A hiring team')} sent this through STUDLYF. Reply from your STUDLYF inbox; your email address is never shared.")
    ok = await _send_to_builder(user_id, f"{org.get('name')}: {subject}", html)
    if not ok:
        await refund(org, "email", email_id, cost)
    await emails_col.insert_one({"email_id": email_id, "org_id": org["org_id"], "user_id": user_id, "application_id": application_id,
                                 "subject": subject, "body": body, "cost": cost if ok else 0, "sent": ok, "at": _iso(),
                                 "by": org["_user"].get("user_id")})
    if not ok:
        raise HTTPException(status_code=502, detail="The email couldn't be sent. You weren't charged; try again later.")
    try:
        await notification_service.create_notification(user_id, "hire_email", f"Message from {tr._plain(org.get('name'))}",
                                                        tr._plain(subject), metadata={"email_id": email_id}, send_email=False)
    except Exception:
        logger.exception("hire email notification failed")
    return {"email_id": email_id, "cost": cost, "sent": True}


# ── Talent search + outreach ──────────────────────────────────────────────────

def _talent_query(q: str, stacks: list, min_score: int, judged: Optional[bool], verified_github: Optional[bool],
                  grad_year: Optional[str]) -> dict:
    query: dict = {"discoverable": True, "is_builder": True}
    if stacks:
        query["stack_keys"] = {"$all": [s.lower() for s in stacks]}
    if min_score:
        query["total"] = {"$gte": min_score}
    if judged:
        query["judged"] = True
    if verified_github:
        query["verified.github"] = True
    if grad_year:
        query["graduation_year"] = str(grad_year)
    if q:
        rx = {"$regex": re.escape(q[:60]), "$options": "i"}
        query["$or"] = [{"name": rx}, {"college": rx}, {"headline": rx}, {"stacks": rx}]
    return query


@router.get("/talent")
async def talent_search(
    q: str = "", stack: Optional[str] = Query(None, description="comma-separated"), min_score: int = 0,
    judged: Optional[bool] = None, verified_github: Optional[bool] = None, grad_year: Optional[str] = None,
    sort: str = "score", page: int = 1, org: dict = Depends(recruiter_org),
):
    stacks = [s.strip() for s in (stack or "").split(",") if s.strip()][:6]
    query = _talent_query(q.strip(), stacks, max(0, min(1000, min_score)), judged, verified_github, grad_year)
    sort_key = {"score": "total", "git": "git_score", "recent": "computed_at"}.get(sort, "total")
    page = max(1, min(50, page))
    rows = [r async for r in builder_scores_col.find(query, {"_id": 0}).sort(sort_key, -1).skip((page - 1) * 24).limit(24)]
    total = await builder_scores_col.count_documents(query)
    contacted = set()
    async for inv in ts.hr_invitations_col.find({"org_id": org["org_id"], "user_id": {"$in": [r["user_id"] for r in rows]}}, {"user_id": 1}):
        contacted.add(inv["user_id"])
    # Popular stacks for the filter chips
    facet = await builder_scores_col.aggregate([
        {"$match": {"discoverable": True, "is_builder": True}}, {"$unwind": "$stacks"},
        {"$group": {"_id": "$stacks", "n": {"$sum": 1}}}, {"$sort": {"n": -1}}, {"$limit": 16},
    ]).to_list(length=16)
    return {
        "results": [{**_candidate_card(r), "contacted": r["user_id"] in contacted} for r in rows],
        "total": total, "page": page, "pages": max(1, -(-total // 24)),
        "popular_stacks": [{"name": f["_id"], "count": f["n"]} for f in facet if f.get("_id")],
    }


@router.get("/talent/{user_id}")
async def talent_detail(user_id: str, org: dict = Depends(recruiter_org)):
    row = await builder_scores_col.find_one({"user_id": user_id, "discoverable": True, "is_builder": True}, {"_id": 0})
    applied = await applications_col.find_one({"user_id": user_id, "org_id": org["org_id"]}, {"_id": 0, "application_id": 1})
    if not row and not applied:
        raise HTTPException(status_code=404, detail="Builder not found")
    if not row:
        row = await builder_scores_col.find_one({"user_id": user_id}, {"_id": 0}) or {"user_id": user_id}
    proof = await proof_profiles_col.find_one({"user_id": user_id}, {"_id": 0, "stats.github.top_repos": 1, "stats.github.languages": 1,
                                                                    "stats.leetcode": 1, "stats.codeforces.rank": 1}) or {}
    card = await proof_cards_col.find_one({"user_id": user_id, "revoked": {"$ne": True}}, {"_id": 0, "card_id": 1}, sort=[("issued_at", -1)])
    inv = await ts.hr_invitations_col.find_one({"org_id": org["org_id"], "user_id": user_id}, {"_id": 0})
    return {
        "candidate": _candidate_card(row),
        "top_repos": ((proof.get("stats") or {}).get("github") or {}).get("top_repos") or [],
        "languages": ((proof.get("stats") or {}).get("github") or {}).get("languages") or [],
        "card_id": (card or {}).get("card_id"),
        "invitation": {"invitation_id": inv["invitation_id"], "status": ts.invitation_status(inv)} if inv else None,
        "applications": [a async for a in applications_col.find({"user_id": user_id, "org_id": org["org_id"]},
                                                               {"_id": 0, "application_id": 1, "job_id": 1, "stage": 1})],
    }


@router.post("/talent/{user_id}/reach-out")
async def reach_out(user_id: str, data: dict = Body(...), org: dict = Depends(recruiter_org)):
    """Invite a discoverable builder to talk. Charged once per builder per org; repeat calls return the same invite."""
    existing = await ts.hr_invitations_col.find_one({"org_id": org["org_id"], "user_id": user_id}, {"_id": 0})
    if existing:
        return {"invitation_id": existing["invitation_id"], "status": ts.invitation_status(existing), "cost": 0, "repeat": True}
    if not await tr._eligible_profile(user_id):
        raise HTTPException(status_code=404, detail="This builder isn't open to recruiters right now")
    message = str(data.get("message") or "").strip()
    if not message:
        raise HTTPException(status_code=400, detail="Write a short message")
    ref = f"hire:{org['org_id']}:{user_id}"
    cost = await charge(org, "reach_out", ref)
    try:
        res = await tr.invite_builder({
            "user_id": user_id, "hr_org": org.get("name") or "", "hr_name": org["_user"].get("full_name") or "",
            "role_title": str(data.get("role_title") or "")[:200], "message": message[:5000], "external_ref": ref,
        }, send_email=False)
    except Exception:
        await refund(org, "reach_out", ref, cost)
        raise
    await ts.hr_invitations_col.update_one({"invitation_id": res["invitation_id"]},
                                           {"$set": {"org_id": org["org_id"], "job_id": data.get("job_id"), "source": "studlyf_hire"}})
    job = None
    if data.get("job_id"):
        job = await jobs_col.find_one({"job_id": data["job_id"], "org_id": org["org_id"]}, {"_id": 0, "title": 1})
    frontend = os.getenv("FRONTEND_URL", "https://studlyf.in").rstrip("/")
    await _send_to_builder(user_id, f"{org.get('name')} wants to talk to you",
                           _plain_email(f"{org.get('name')} found your proof on STUDLYF",
                                        _body_html(message) + (f"<p>Role: <b>{escape(job['title'])}</b></p>" if job else "")
                                        + f"<p><a href=\"{frontend}/#/hr-invitations\" style=\"color:#0f172a;font-weight:600\">Open the invitation</a></p>"))
    return {**res, "cost": cost}


@router.get("/inbox")
async def inbox(org: dict = Depends(recruiter_org)):
    invs = [i async for i in ts.hr_invitations_col.find({"org_id": org["org_id"]}, {"_id": 0}).sort("created_at", -1).limit(200)]
    rows = await _candidate_rows([i["user_id"] for i in invs])
    unread = {}
    async for m in ts.hr_messages_col.find({"invitation_id": {"$in": [i["invitation_id"] for i in invs]}, "from": "builder"},
                                           {"_id": 0, "invitation_id": 1, "created_at": 1}):
        unread[m["invitation_id"]] = max(unread.get(m["invitation_id"], ""), m.get("created_at") or "")
    return {"threads": [{
        "invitation_id": i["invitation_id"], "status": ts.invitation_status(i), "role_title": i.get("role_title"),
        "created_at": i.get("created_at"), "last_builder_message_at": unread.get(i["invitation_id"]),
        "candidate": _candidate_card(rows.get(i["user_id"])),
    } for i in invs]}


async def _my_invitation(invitation_id: str, org: dict) -> dict:
    inv = await ts.hr_invitations_col.find_one({"invitation_id": invitation_id, "org_id": org["org_id"]}, {"_id": 0})
    if not inv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return inv


@router.get("/inbox/{invitation_id}")
async def thread(invitation_id: str, org: dict = Depends(recruiter_org)):
    await _my_invitation(invitation_id, org)
    status = await tr.get_invitation(invitation_id)
    messages = await tr.get_hr_messages(invitation_id, since=None)
    return {"invitation": status, "messages": messages.get("messages", messages) if isinstance(messages, dict) else messages}


@router.post("/inbox/{invitation_id}/messages")
async def send_thread_message(invitation_id: str, data: dict = Body(...), org: dict = Depends(recruiter_org)):
    await _my_invitation(invitation_id, org)
    payload = {"kind": data.get("kind") or "text", "body": data.get("body"), "meeting": data.get("meeting"),
               "external_ref": data.get("external_ref") or str(uuid.uuid4())}
    return await tr.post_hr_message(invitation_id, payload)


@router.post("/inbox/{invitation_id}/withdraw")
async def withdraw(invitation_id: str, org: dict = Depends(recruiter_org)):
    await _my_invitation(invitation_id, org)
    return await tr.withdraw_invitation(invitation_id)


# ── Jobs board (builders) ─────────────────────────────────────────────────────

def _public_job(j: dict) -> dict:
    return {k: j.get(k) for k in ("job_id", "title", "org_name", "type", "workplace", "location", "pay", "description",
                                  "stacks", "questions", "min_score", "status", "created_at")}


@jobs_router.get("")
async def browse_jobs(q: str = "", stack: Optional[str] = None, type: Optional[str] = None, workplace: Optional[str] = None):
    query: dict = {"status": "open"}
    if q.strip():
        rx = {"$regex": re.escape(q.strip()[:60]), "$options": "i"}
        query["$or"] = [{"title": rx}, {"org_name": rx}, {"location": rx}, {"stacks": rx}]
    if stack:
        query["stack_keys"] = stack.strip().lower()
    if type in JOB_TYPES:
        query["type"] = type
    if workplace in WORKPLACES:
        query["workplace"] = workplace
    jobs = [_public_job(j) async for j in jobs_col.find(query, {"_id": 0}).sort("created_at", -1).limit(100)]
    return {"jobs": jobs}


@jobs_router.get("/me/applications")
async def my_job_applications(user: dict = Depends(get_auth_user)):
    uid = str(user.get("user_id") or "")
    apps = [a async for a in applications_col.find({"user_id": uid}, {"_id": 0}).sort("created_at", -1).limit(100)]
    jobs = {j["job_id"]: j async for j in jobs_col.find({"job_id": {"$in": [a["job_id"] for a in apps]}}, {"_id": 0})}
    return {"applications": [{
        "application_id": a["application_id"], "job_id": a["job_id"], "created_at": a.get("created_at"),
        "status": BUILDER_STAGE_LABEL.get(a.get("stage", "applied"), "Applied"),
        "job": _public_job(jobs.get(a["job_id"], {})),
    } for a in apps]}


@jobs_router.get("/{job_id}")
async def view_job(job_id: str):
    job = await jobs_col.find_one({"job_id": job_id, "status": {"$in": ["open", "closed"]}}, {"_id": 0})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    org = await orgs_col.find_one({"org_id": job["org_id"]}, {"_id": 0, "name": 1, "website": 1, "about": 1}) or {}
    return {"job": _public_job(job), "org": org}


@jobs_router.get("/{job_id}/my-application")
async def my_application_for_job(job_id: str, user: dict = Depends(get_auth_user)):
    a = await applications_col.find_one({"job_id": job_id, "user_id": str(user.get("user_id") or "")}, {"_id": 0})
    if not a:
        return {"application": None}
    return {"application": {"application_id": a["application_id"], "created_at": a.get("created_at"),
                            "status": BUILDER_STAGE_LABEL.get(a.get("stage", "applied"), "Applied")}}


@jobs_router.post("/{job_id}/apply")
async def apply_job(job_id: str, data: dict = Body(default={}), user: dict = Depends(get_auth_user)):
    uid = str(user.get("user_id") or "")
    if not tr.is_builder_role(user.get("role")):
        raise HTTPException(status_code=403, detail="Apply from a builder account")
    job = await jobs_col.find_one({"job_id": job_id}, {"_id": 0})
    if not job or job.get("status") != "open":
        raise HTTPException(status_code=404, detail="This job isn't taking applications")
    if await applications_col.find_one({"job_id": job_id, "user_id": uid}, {"_id": 1}):
        raise HTTPException(status_code=409, detail="You've already applied to this job")
    answers_in = data.get("answers") or {}
    answers = {}
    for q in job.get("questions") or []:
        text = str(answers_in.get(q["id"]) or "").strip()
        if q.get("required") and not text:
            raise HTTPException(status_code=400, detail=f"Answer: {q['text']}")
        if len(text) > MAX["answer"]:
            raise HTTPException(status_code=400, detail="An answer is too long (max 3000)")
        if text:
            answers[q["id"]] = {"question": q["text"], "answer": text}
    note = str(data.get("note") or "").strip()[:MAX["note"]]

    score = await recompute(uid)
    if job.get("min_score") and score["total"] < job["min_score"]:
        raise HTTPException(status_code=400, detail=f"This job asks for a STUDLYF score of {job['min_score']}+. Yours is {score['total']}.")
    card = await proof_cards_col.find_one({"user_id": uid, "revoked": {"$ne": True}}, {"_id": 0, "card_id": 1}, sort=[("issued_at", -1)])
    app = {"application_id": str(uuid.uuid4()), "job_id": job_id, "org_id": job["org_id"], "user_id": uid,
           "answers": answers, "note": note, "stage": "applied", "history": [{"stage": "applied", "at": _iso(), "by": uid}],
           "snapshot": {"total": score["total"], "git_score": score["git_score"], "card_id": (card or {}).get("card_id"),
                        "stacks": [s["name"] for s in score["stacks"][:6]]},
           "created_at": _iso(), "updated_at": _iso()}
    await ensure_indexes()
    await applications_col.insert_one(dict(app))
    await jobs_col.update_one({"job_id": job_id}, {"$inc": {"applicants": 1}})
    org = await orgs_col.find_one({"org_id": job["org_id"]}, {"_id": 0, "members": 1}) or {}
    for member in org.get("members") or []:
        try:
            await notification_service.create_notification(member, "job_new_applicant", "New applicant",
                                                            f"Someone applied to {tr._plain(job.get('title'))}.", metadata={"job_id": job_id})
        except Exception:
            pass
    return {"application_id": app["application_id"], "status": "Applied"}


@jobs_router.delete("/{job_id}/apply")
async def withdraw_application(job_id: str, user: dict = Depends(get_auth_user)):
    res = await applications_col.delete_one({"job_id": job_id, "user_id": str(user.get("user_id") or ""), "stage": {"$in": ["applied", "screening"]}})
    if not res.deleted_count:
        raise HTTPException(status_code=404, detail="Nothing to withdraw (or the hiring team already moved you forward)")
    await jobs_col.update_one({"job_id": job_id}, {"$inc": {"applicants": -1}})
    return {"withdrawn": True}
