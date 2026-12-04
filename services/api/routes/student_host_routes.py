"""
Student hosts: any signed-in student can host a hackathon from a personal organiser workspace.

A workspace is an ordinary institutions_col record (type "student_host", owned by the student), so
every existing organiser endpoint works unchanged: auth_institution accepts the student for
THEIR OWN workspace only (users.host_workspace_id), while their role stays "student" and the rest
of their account behaves as before.

Trust levels (shown to participants as a badge, unlike Unstop which shows none):
  student       any signed-in student          100 participants, no cash prizes
  verified      confirmed college email         2000 participants, cash prizes
  backed        a faculty member / official     5000 participants, cash prizes, college named
                confirms through their own college email (one-time emailed link)
  organisation  college or company account (admin-approved organiser), plan limits

Safety nets:
  * Review before going live for a student host's first hackathon, cash prizes, or more than
    500 participants (college-backed hosts skip it). The event waits as IN_REVIEW, hidden from the
    public, until an admin approves it.
  * Anyone signed in can report a hackathon; every host builds a public track record.
"""
from __future__ import annotations

import logging
import os
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from html import escape
from typing import Any, Dict, List, Optional

from bson import ObjectId
from fastapi import APIRouter, Body, Depends, HTTPException

from auth_institution import _is_admin, get_auth_user, is_student_host_of
from db import db, events_col, institutions_col, opportunities_col, users_col

logger = logging.getLogger("student_host")
router = APIRouter(tags=["Student hosts"])

endorsements_col = db["host_endorsements"]
reports_col = db["hackathon_reports"]

TIERS: Dict[str, Dict[str, Any]] = {
    "student": {"tier": "student", "max_participants": 100, "cash_prizes": False},
    "verified": {"tier": "verified", "max_participants": 2000, "cash_prizes": True},
    "backed": {"tier": "backed", "max_participants": 5000, "cash_prizes": True},
}
REVIEW_OVER_PARTICIPANTS = 500
ENDORSE_TTL_DAYS = 14
LIVE_LIKE = {"LIVE", "PUBLISHED", "ACTIVE", "UPCOMING"}

# Academic email domains: *.edu, *.edu.<cc>, *.ac.<cc> (e.g. iitb.ac.in, mit.edu, ox.ac.uk)
_ACADEMIC = re.compile(r"(\.edu|\.edu\.[a-z]{2}|\.ac\.[a-z]{2})$", re.I)
_ORGANIZER_ROLES = {"institution", "admin", "super_admin"}
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def email_domain(email: Optional[str]) -> str:
    return str(email or "").rsplit("@", 1)[-1].strip().lower()


def is_academic_email(email: Optional[str]) -> bool:
    d = email_domain(email)
    return bool(d) and bool(_ACADEMIC.search(d))


# ── trust level ─────────────────────────────────────────────────────────────────────────────────

def trust_level(user_doc: Optional[dict], workspace: Optional[dict]) -> str:
    if (workspace or {}).get("backed_by"):
        return "backed"
    u = user_doc or {}
    if u.get("email_verified") and is_academic_email(u.get("email")):
        return "verified"
    return "student"


def host_limits(user_doc: Optional[dict], workspace: Optional[dict] = None) -> Dict[str, Any]:
    return dict(TIERS[trust_level(user_doc, workspace)])


def trust_badge(level: str, user_doc: Optional[dict], workspace: Optional[dict]) -> Dict[str, Any]:
    ws = workspace or {}
    if level == "organisation":
        return {"level": level, "label": "Verified organisation"}
    if level == "backed":
        college = (ws.get("backed_by") or {}).get("college") or email_domain((ws.get("backed_by") or {}).get("email"))
        return {"level": level, "label": f"Backed by {college}", "college": college}
    if level == "verified":
        college = (user_doc or {}).get("college_name") or email_domain((user_doc or {}).get("email"))
        return {"level": level, "label": f"Verified student · {college}", "college": college}
    return {"level": "student", "label": "Student host"}


async def host_record(workspace_id: str) -> Dict[str, Any]:
    """Public track record: hackathons run and results published on this workspace."""
    q = {"institution_id": str(workspace_id), "status": {"$nin": ["DELETED", "DRAFT", "IN_REVIEW"]}}
    run = await events_col.count_documents(q)
    published = await events_col.count_documents({**q, "$or": [{"results_published": True}, {"finalized_at": {"$exists": True, "$ne": None}}]})
    return {"hackathons": run, "results_published": published}


async def event_host_trust(event: dict) -> Dict[str, Any]:
    """Badge + record for any hackathon (student-hosted or organisation)."""
    iid = str(event.get("institution_id") or "")
    if event.get("host_type") == "student":
        ws = await institutions_col.find_one({"institution_id": iid}, {"_id": 0})
        u = await users_col.find_one({"user_id": event.get("host_user_id")}, {"email": 1, "email_verified": 1, "college_name": 1})
        badge = trust_badge(trust_level(u, ws), u, ws)
        badge["host_name"] = (ws or {}).get("name")
    else:
        badge = trust_badge("organisation", None, None)
    badge["record"] = await host_record(iid) if iid else {"hackathons": 0, "results_published": 0}
    return badge


# ── loading the caller ──────────────────────────────────────────────────────────────────────────

async def _load(user: dict):
    uid = user.get("user_id")
    doc = await users_col.find_one({"user_id": uid}, {"_id": 0, "user_id": 1, "email": 1, "email_verified": 1,
                                                       "full_name": 1, "role": 1, "host_workspace_id": 1, "college_name": 1})
    if not doc:
        raise HTTPException(status_code=404, detail="Account not found")
    ws = None
    if doc.get("host_workspace_id"):
        ws = await institutions_col.find_one({"institution_id": doc["host_workspace_id"]}, {"_id": 0})
    return doc, ws


async def _status(user_doc: dict, workspace: Optional[dict]) -> Dict[str, Any]:
    level = trust_level(user_doc, workspace)
    limits = dict(TIERS[level])
    out: Dict[str, Any] = {
        "enabled": bool(workspace),
        "workspace_id": (workspace or {}).get("institution_id"),
        "workspace_name": (workspace or {}).get("name"),
        "level": level,
        "verified": level in ("verified", "backed"),
        "badge": trust_badge(level, user_doc, workspace),
        "limits": limits,
        "backed_by": {k: v for k, v in ((workspace or {}).get("backed_by") or {}).items() if k in ("name", "college", "confirmed_at")} or None,
        "review_rules": {"first_hackathon": not (workspace or {}).get("approved_events"), "over_participants": REVIEW_OVER_PARTICIPANTS,
                         "cash_prizes": True, "skipped_when_backed": True},
        "how_to_verify": None if level != "student" else
            "Sign up or switch to your college email (ending in .ac.in or .edu) and confirm it.",
    }
    if workspace:
        pending = await endorsements_col.find_one({"workspace_id": workspace["institution_id"], "status": "pending",
                                                   "expires_at": {"$gt": _now()}}, {"_id": 0, "faculty_name": 1, "faculty_email": 1, "created_at": 1})
        out["pending_endorsement"] = pending
        out["record"] = await host_record(workspace["institution_id"])
    return out


# ── hosting status / activation ─────────────────────────────────────────────────────────────────

@router.get("/api/v1/host/me")
async def host_status(user: dict = Depends(get_auth_user)):
    """Whether this student can host yet, their workspace, trust level and limits."""
    doc, ws = await _load(user)
    if str(doc.get("role") or "").lower() in _ORGANIZER_ROLES:
        # Organizer accounts host from their organization workspace, with their plan's limits
        return {"enabled": True, "organizer": True, "workspace_id": user.get("institution_id"), "verified": True,
                "level": "organisation", "badge": trust_badge("organisation", None, None),
                "limits": {"tier": "organisation", "max_participants": None, "cash_prizes": True}}
    return await _status(doc, ws)


@router.post("/api/v1/host/activate")
async def activate_hosting(payload: Optional[Dict[str, Any]] = Body(default=None), user: dict = Depends(get_auth_user)):
    """Create the student's personal hosting workspace (idempotent)."""
    doc, ws = await _load(user)
    if str(doc.get("role") or "").lower() in _ORGANIZER_ROLES:
        raise HTTPException(status_code=400, detail="Organizer accounts already host from their organization.")
    if ws:
        return await _status(doc, ws)

    name = str((payload or {}).get("name") or "").strip()[:80] or f"{(doc.get('full_name') or 'Student').strip()}"
    now = _now().isoformat()
    ws = {
        "institution_id": str(uuid.uuid4()),
        "name": name,
        "type": "student_host",
        "created_by": doc["user_id"],
        "email": doc.get("email"),
        "logo_url": "", "website": "", "phone": "",
        "bio": "Hackathons hosted by a STUDLYF student.",
        "social": {"linkedin": "", "twitter": "", "instagram": ""},
        "notifications": {"registrations": True, "submissions": True, "evaluations": True, "updates": False},
        "approved_events": 0,
        "created_at": now, "updated_at": now,
    }
    await institutions_col.insert_one(dict(ws))
    # Only set if still empty, so two quick clicks can't create two workspaces for one student
    res = await users_col.update_one({"user_id": doc["user_id"], "host_workspace_id": {"$in": [None, ""]}},
                                     {"$set": {"host_workspace_id": ws["institution_id"]}})
    if res.modified_count == 0:
        await institutions_col.delete_one({"institution_id": ws["institution_id"]})
        doc, ws = await _load(user)
        return await _status(doc, ws)
    logger.info("student %s activated hosting workspace %s", doc["user_id"], ws["institution_id"])
    doc["host_workspace_id"] = ws["institution_id"]
    return await _status(doc, ws)


# ── faculty backing ─────────────────────────────────────────────────────────────────────────────

def _frontend_url() -> str:
    return (os.getenv("FRONTEND_URL") or "http://localhost:3001").rstrip("/")


@router.post("/api/v1/host/endorsement")
async def request_endorsement(payload: Dict[str, Any] = Body(...), user: dict = Depends(get_auth_user)):
    """Ask a faculty member or college official to back this host. They confirm through a one-time
    link sent to their college email, which proves they own that address."""
    doc, ws = await _load(user)
    if not ws:
        raise HTTPException(status_code=400, detail="Start hosting first.")
    name = str(payload.get("faculty_name") or "").strip()[:80]
    email = str(payload.get("faculty_email") or "").strip().lower()[:120]
    college = str(payload.get("college") or "").strip()[:120]
    if not name or not _EMAIL.match(email):
        raise HTTPException(status_code=400, detail="Add the faculty member's name and email.")
    if not is_academic_email(email):
        raise HTTPException(status_code=400, detail="Use their official college email (ending in .ac.in or .edu).")
    if email == str(doc.get("email") or "").lower():
        raise HTTPException(status_code=400, detail="A faculty member has to back you; you can't back yourself.")
    if (ws.get("backed_by") or {}):
        raise HTTPException(status_code=400, detail="You're already backed by your college.")
    if await endorsements_col.count_documents({"workspace_id": ws["institution_id"], "created_at": {"$gt": _now() - timedelta(days=1)}}) >= 3:
        raise HTTPException(status_code=429, detail="You've sent 3 requests today. Try again tomorrow.")

    token = secrets.token_urlsafe(24)
    await endorsements_col.update_many({"workspace_id": ws["institution_id"], "status": "pending"}, {"$set": {"status": "replaced"}})
    await endorsements_col.insert_one({
        "token": token, "workspace_id": ws["institution_id"], "host_user_id": doc["user_id"],
        "host_name": ws.get("name") or doc.get("full_name"), "host_email": doc.get("email"),
        "faculty_name": name, "faculty_email": email, "college": college or email_domain(email),
        "status": "pending", "created_at": _now(), "expires_at": _now() + timedelta(days=ENDORSE_TTL_DAYS),
    })
    link = f"{_frontend_url()}/#/h/endorse/{token}"
    host = escape(ws.get("name") or doc.get("full_name") or "A student")
    try:
        from services.email_service import send_notification_email
        await send_notification_email(email, f"{ws.get('name') or 'A student'} asked you to back their hackathons on STUDLYF", f"""
            <p>Hi {escape(name)},</p>
            <p><b>{host}</b> ({escape(str(doc.get('email') or ''))}) hosts hackathons on STUDLYF and asked you to confirm
            that you know them and back their events for {escape(college or email_domain(email))}.</p>
            <p><a href="{link}">Review and confirm</a> (the link works for {ENDORSE_TTL_DAYS} days).</p>
            <p>If you don't know them, ignore this email or choose "I don't back this host".</p>""")
    except Exception as e:  # the request still exists; the host can resend
        logger.warning("endorsement email failed: %s", e)
    return await _status(doc, ws)


async def _endorsement(token: str) -> dict:
    e = await endorsements_col.find_one({"token": str(token)[:64]})
    if not e:
        raise HTTPException(status_code=404, detail="This link isn't valid.")
    exp = e.get("expires_at")
    if exp and exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if e.get("status") == "pending" and exp and exp < _now():
        raise HTTPException(status_code=410, detail="This link has expired. Ask the student to send a new one.")
    return e


@router.get("/api/v1/host/endorse/{token}")
async def view_endorsement(token: str):
    """Public: what the faculty member is asked to confirm (no account needed)."""
    e = await _endorsement(token)
    return {"host_name": e.get("host_name"), "host_email": e.get("host_email"), "faculty_name": e.get("faculty_name"),
            "college": e.get("college"), "status": e.get("status")}


@router.post("/api/v1/host/endorse/{token}")
async def decide_endorsement(token: str, payload: Dict[str, Any] = Body(...)):
    """Public, by emailed link: the faculty member backs the host, or declines."""
    e = await _endorsement(token)
    if e.get("status") != "pending":
        return {"status": e.get("status")}
    decision = str(payload.get("decision") or "").lower()
    if decision not in ("confirm", "decline"):
        raise HTTPException(status_code=400, detail="Choose confirm or decline.")
    now = _now()
    if decision == "decline":
        await endorsements_col.update_one({"_id": e["_id"], "status": "pending"}, {"$set": {"status": "declined", "decided_at": now}})
        return {"status": "declined"}
    claim = await endorsements_col.update_one({"_id": e["_id"], "status": "pending"}, {"$set": {"status": "confirmed", "decided_at": now}})
    if claim.modified_count:
        await institutions_col.update_one({"institution_id": e["workspace_id"]}, {"$set": {"backed_by": {
            "name": e.get("faculty_name"), "email": e.get("faculty_email"), "college": e.get("college"), "confirmed_at": now.isoformat()}}})
        logger.info("workspace %s backed by %s", e["workspace_id"], e.get("faculty_email"))
    return {"status": "confirmed"}


# ── limits + review on create/edit ──────────────────────────────────────────────────────────────

def _has_cash_prize(event_data: dict) -> bool:
    prizes = event_data.get("prizes") or event_data.get("prizeDetails") or []
    if isinstance(prizes, dict):
        prizes = list(prizes.values())
    for p in prizes if isinstance(prizes, list) else []:
        if isinstance(p, dict):
            kind = str(p.get("type") or p.get("kind") or "").lower()
            try:
                amount = float(str(p.get("amount") or p.get("cash") or 0).replace(",", ""))
            except ValueError:
                amount = 0
            if amount > 0 and kind in ("", "cash", "money", "inr", "usd"):
                return True
    return False


def _review_reasons(event_data: dict, workspace: Optional[dict], level: str, cap: int) -> List[str]:
    if level == "backed":
        return []
    reasons = []
    if not (workspace or {}).get("approved_events"):
        reasons.append("first_hackathon")
    if _has_cash_prize(event_data):
        reasons.append("cash_prizes")
    if cap > REVIEW_OVER_PARTICIPANTS:
        reasons.append("over_participants")
    return reasons


async def apply_student_host_limits(event_data: dict, user: dict, institution_id: Optional[str] = None,
                                    existing: Optional[dict] = None) -> None:
    """For events created or edited by a student host: tag the host, clamp to their tier, and hold
    risky ones for review. Organizer and admin events are untouched. On an edit, pass the stored
    event's institution_id (and the stored event)."""
    iid = institution_id or event_data.get("institution_id")
    if not iid or not is_student_host_of(user, iid):
        return
    doc = await users_col.find_one({"user_id": user.get("user_id")}, {"email": 1, "email_verified": 1, "college_name": 1})
    ws = await institutions_col.find_one({"institution_id": str(iid)}, {"_id": 0})
    level = trust_level(doc, ws)
    limits = TIERS[level]
    event_data["host_type"] = "student"
    event_data["host_user_id"] = user.get("user_id")
    cap = limits["max_participants"]
    try:
        asked = int(event_data.get("max_participants") or (existing or {}).get("max_participants") or 0)
    except (TypeError, ValueError):
        asked = 0
    event_data["max_participants"] = min(asked, cap) if asked > 0 else cap
    merged = {**(existing or {}), **event_data}
    if not limits["cash_prizes"] and _has_cash_prize(merged):
        raise HTTPException(status_code=403, detail="Cash prizes need a verified host. Confirm your college email to unlock them.")

    # Review before going live
    wants_live = str(event_data.get("status") or "").upper() in LIVE_LIKE
    if not wants_live:
        return
    reasons = _review_reasons(merged, ws, level, event_data["max_participants"])
    approved = set(((existing or {}).get("review") or {}).get("approved_reasons") or [])
    if ((existing or {}).get("review") or {}).get("state") == "approved":
        reasons = [r for r in reasons if r not in approved and r != "first_hackathon"]
    if reasons:
        event_data["status"] = "IN_REVIEW"
        event_data["review"] = {"state": "pending", "reasons": reasons, "requested_status": "LIVE",
                                "requested_at": _now().isoformat(), "approved_reasons": sorted(approved)}


# ── admin review ────────────────────────────────────────────────────────────────────────────────

def _require_admin(user: dict) -> None:
    if not _is_admin(user.get("role")):
        raise HTTPException(status_code=403, detail="Admin access required")


def _oid(event_id: str):
    try:
        return ObjectId(str(event_id))
    except Exception:
        raise HTTPException(status_code=404, detail="Hackathon not found")


@router.get("/api/v1/admin/hackathon-reviews")
async def list_reviews(user: dict = Depends(get_auth_user)):
    _require_admin(user)
    rows = await events_col.find({"status": "IN_REVIEW"}, {"title": 1, "institution_id": 1, "host_user_id": 1, "host_type": 1, "review": 1,
                                                             "max_participants": 1, "prizes": 1, "created_at": 1}).sort("created_at", 1).to_list(200)
    out = []
    for r in rows:
        trust = await event_host_trust(r)
        out.append({"id": str(r["_id"]), "title": r.get("title"), "host": trust.get("host_name"), "badge": trust.get("label"),
                    "reasons": (r.get("review") or {}).get("reasons"), "max_participants": r.get("max_participants"),
                    "requested_at": (r.get("review") or {}).get("requested_at")})
    return out


@router.post("/api/v1/admin/hackathon-reviews/{event_id}")
async def decide_review(event_id: str, payload: Dict[str, Any] = Body(...), user: dict = Depends(get_auth_user)):
    _require_admin(user)
    ev = await events_col.find_one({"_id": _oid(event_id)})
    if not ev or ev.get("status") != "IN_REVIEW":
        raise HTTPException(status_code=404, detail="Nothing to review for this hackathon")
    decision = str(payload.get("decision") or "").lower()
    note = str(payload.get("note") or "").strip()[:500]
    review = dict(ev.get("review") or {})
    now = _now().isoformat()
    if decision == "approve":
        # Approval must not bypass the workspace's live-listing limit
        from services.subscription_service import validate_new_listing_against_plan
        try:
            await validate_new_listing_against_plan(str(ev.get("institution_id")), deadline_value=ev.get("registrationDeadline"),
                                                    deadline_label="registration window", start_date_value=ev.get("registrationStartDate"))
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=f"Can't go live yet: {ve}")
        review.update({"state": "approved", "decided_at": now, "decided_by": user.get("user_id"), "note": note,
                       "approved_reasons": sorted(set(review.get("approved_reasons") or []) | set(review.get("reasons") or []))})
        new_status = review.get("requested_status") or "LIVE"
        await events_col.update_one({"_id": ev["_id"]}, {"$set": {"status": new_status, "review": review}})
        await opportunities_col.update_many({"event_link_id": str(ev["_id"])}, {"$set": {"status": "active"}})
        await institutions_col.update_one({"institution_id": ev.get("institution_id")}, {"$inc": {"approved_events": 1}})
        msg = f"Your hackathon \"{ev.get('title')}\" was approved and is now live."
    elif decision == "reject":
        if not note:
            raise HTTPException(status_code=400, detail="Tell the host why, so they can fix it.")
        review.update({"state": "rejected", "decided_at": now, "decided_by": user.get("user_id"), "note": note})
        await events_col.update_one({"_id": ev["_id"]}, {"$set": {"status": "DRAFT", "review": review}})
        msg = f"Your hackathon \"{ev.get('title')}\" needs changes before it can go live: {note}"
    else:
        raise HTTPException(status_code=400, detail="Choose approve or reject.")
    try:
        from db import notifications_col
        await notifications_col.insert_one({"user_id": str(ev.get("host_user_id") or ""), "type": "hackathon_review",
                                            "message": msg, "is_read": False, "created_at": now, "meta": {"event_id": str(ev["_id"])}})
    except Exception as e:
        logger.warning("review notification failed: %s", e)
    return {"status": review["state"]}


# ── public trust + reports ──────────────────────────────────────────────────────────────────────

@router.get("/api/v1/hackathons/{event_id}/host-trust")
async def get_host_trust(event_id: str):
    ev = await events_col.find_one({"_id": _oid(event_id)}, {"institution_id": 1, "host_type": 1, "host_user_id": 1, "status": 1})
    if not ev or str(ev.get("status") or "").upper() in ("DELETED", "DRAFT", "IN_REVIEW"):
        raise HTTPException(status_code=404, detail="Hackathon not found")
    return await event_host_trust(ev)


REPORT_REASONS = {"fake_prizes", "spam", "misleading", "unsafe", "copied", "other"}


@router.post("/api/v1/hackathons/{event_id}/report")
async def report_hackathon(event_id: str, payload: Dict[str, Any] = Body(...), user: dict = Depends(get_auth_user)):
    ev = await events_col.find_one({"_id": _oid(event_id)}, {"_id": 1, "title": 1})
    if not ev:
        raise HTTPException(status_code=404, detail="Hackathon not found")
    reason = str(payload.get("reason") or "").lower()
    if reason not in REPORT_REASONS:
        raise HTTPException(status_code=400, detail="Pick a reason.")
    details = str(payload.get("details") or "").strip()[:1000]
    await reports_col.update_one(
        {"event_id": str(ev["_id"]), "reporter_id": user.get("user_id")},
        {"$set": {"reason": reason, "details": details, "status": "open", "title": ev.get("title"), "updated_at": _now()},
         "$setOnInsert": {"created_at": _now()}}, upsert=True)
    return {"status": "reported"}


@router.get("/api/v1/admin/hackathon-reports")
async def list_reports(user: dict = Depends(get_auth_user)):
    _require_admin(user)
    rows = await reports_col.find({"status": "open"}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return rows
