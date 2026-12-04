"""
Student hosts: any signed-in student can host a hackathon from a personal organiser workspace.

A workspace is an ordinary institutions_col record (type "student_host", owned by the student), so
every existing organiser endpoint works unchanged: auth_institution accepts the student for
THEIR OWN workspace only (users.host_workspace_id), while their role stays "student" and the rest
of their account behaves as before.

Tiers (better-than-Unstop default: free for everyone, limits instead of paywalls):
  unverified  up to 100 participants, no cash prizes
  verified    confirmed college email (academic domain): up to 2000 participants, cash prizes allowed
"""
from __future__ import annotations

import logging
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from fastapi import APIRouter, Body, Depends, HTTPException

from auth_institution import get_auth_user, is_student_host_of
from db import institutions_col, users_col

logger = logging.getLogger("student_host")
router = APIRouter(tags=["Student hosts"])

UNVERIFIED = {"tier": "unverified", "max_participants": 100, "cash_prizes": False}
VERIFIED = {"tier": "verified", "max_participants": 2000, "cash_prizes": True}

# Academic email domains: *.edu, *.edu.<cc>, *.ac.<cc> (e.g. iitb.ac.in, mit.edu, ox.ac.uk)
_ACADEMIC = re.compile(r"(\.edu|\.edu\.[a-z]{2}|\.ac\.[a-z]{2})$", re.I)
_ORGANIZER_ROLES = {"institution", "admin", "super_admin"}


def is_academic_email(email: Optional[str]) -> bool:
    domain = str(email or "").rsplit("@", 1)[-1].strip().lower()
    return bool(domain) and bool(_ACADEMIC.search(domain))


def host_limits(user_doc: Optional[dict]) -> Dict[str, Any]:
    u = user_doc or {}
    verified = bool(u.get("email_verified")) and is_academic_email(u.get("email"))
    return dict(VERIFIED if verified else UNVERIFIED)


def _status(user_doc: dict, workspace: Optional[dict]) -> Dict[str, Any]:
    limits = host_limits(user_doc)
    return {
        "enabled": bool(workspace),
        "workspace_id": (workspace or {}).get("institution_id"),
        "workspace_name": (workspace or {}).get("name"),
        "verified": limits["tier"] == "verified",
        "limits": limits,
        # what unlocks the verified tier, shown in the UI when not verified yet
        "how_to_verify": None if limits["tier"] == "verified" else
            "Sign up or switch to your college email (ending in .ac.in or .edu) and confirm it.",
    }


async def _load(user: dict):
    uid = user.get("user_id")
    doc = await users_col.find_one({"user_id": uid}, {"_id": 0, "user_id": 1, "email": 1, "email_verified": 1,
                                                       "full_name": 1, "role": 1, "host_workspace_id": 1})
    if not doc:
        raise HTTPException(status_code=404, detail="Account not found")
    ws = None
    if doc.get("host_workspace_id"):
        ws = await institutions_col.find_one({"institution_id": doc["host_workspace_id"]}, {"_id": 0})
    return doc, ws


@router.get("/api/v1/host/me")
async def host_status(user: dict = Depends(get_auth_user)):
    """Whether this student can host yet, their workspace and their limits."""
    doc, ws = await _load(user)
    if str(doc.get("role") or "").lower() in _ORGANIZER_ROLES:
        # Organizer accounts host from their organization workspace, with their plan's limits
        return {"enabled": True, "organizer": True, "workspace_id": user.get("institution_id"), "verified": True,
                "limits": {"tier": "organizer", "max_participants": None, "cash_prizes": True}}
    return _status(doc, ws)


@router.post("/api/v1/host/activate")
async def activate_hosting(payload: Optional[Dict[str, Any]] = Body(default=None), user: dict = Depends(get_auth_user)):
    """Create the student's personal hosting workspace (idempotent)."""
    doc, ws = await _load(user)
    if str(doc.get("role") or "").lower() in _ORGANIZER_ROLES:
        raise HTTPException(status_code=400, detail="Organizer accounts already host from their organization.")
    if ws:
        return _status(doc, ws)

    name = str((payload or {}).get("name") or "").strip()[:80] or f"{(doc.get('full_name') or 'Student').strip()}"
    now = datetime.now(timezone.utc).isoformat()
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
        "created_at": now, "updated_at": now,
    }
    await institutions_col.insert_one(dict(ws))
    # Only set if still empty, so two quick clicks can't create two workspaces for one student
    res = await users_col.update_one({"user_id": doc["user_id"], "host_workspace_id": {"$in": [None, ""]}},
                                     {"$set": {"host_workspace_id": ws["institution_id"]}})
    if res.modified_count == 0:
        await institutions_col.delete_one({"institution_id": ws["institution_id"]})
        doc, ws = await _load(user)
        return _status(doc, ws)
    logger.info("student %s activated hosting workspace %s", doc["user_id"], ws["institution_id"])
    doc["host_workspace_id"] = ws["institution_id"]
    return _status(doc, ws)


async def apply_student_host_limits(event_data: dict, user: dict, institution_id: Optional[str] = None) -> None:
    """For events created or edited by a student host: tag the host and clamp to their tier.
    Organizer and admin events are untouched. On an edit, pass the stored event's institution_id."""
    iid = institution_id or event_data.get("institution_id")
    if not iid or not is_student_host_of(user, iid):
        return
    doc = await users_col.find_one({"user_id": user.get("user_id")}, {"email": 1, "email_verified": 1})
    limits = host_limits(doc)
    event_data["host_type"] = "student"
    event_data["host_user_id"] = user.get("user_id")
    cap = limits["max_participants"]
    try:
        asked = int(event_data.get("max_participants") or 0)
    except (TypeError, ValueError):
        asked = 0
    event_data["max_participants"] = min(asked, cap) if asked > 0 else cap
    if not limits["cash_prizes"] and _has_cash_prize(event_data):
        raise HTTPException(status_code=403, detail="Cash prizes need a verified host. Confirm your college email to unlock them.")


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
