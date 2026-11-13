"""Who may see a hackathon's submissions, scores and standings.

Before results are published, rankings and other teams' submissions are visible only to the
event's organizer (and admins): showing them earlier leaks judging in progress and lets teams
copy each other's work. After the organizer publishes results, anyone may see them.
"""
from __future__ import annotations

from typing import Optional

from bson import ObjectId
from fastapi import HTTPException

from auth_institution import assert_institution_owns_event


async def owns_event(event_id: str, user: Optional[dict]) -> bool:
    if not user or not event_id:
        return False
    try:
        await assert_institution_owns_event(str(event_id), user)
        return True
    except HTTPException:
        return False


async def results_published(event_id: str) -> bool:
    from db import events_col, results_col
    query = [{"event_id": str(event_id)}, {"event_link_id": str(event_id)}]
    if ObjectId.is_valid(str(event_id)):
        query.insert(0, {"_id": ObjectId(str(event_id))})
    event = await events_col.find_one({"$or": query}, {"finalized_at": 1, "results_published": 1})
    if event and (event.get("finalized_at") or event.get("results_published")):
        return True
    eid = str(event["_id"]) if event else str(event_id)
    return bool(await results_col.find_one({"event_id": eid}, {"_id": 1}))


async def can_see_results(event_id: str, user: Optional[dict]) -> bool:
    return await owns_event(event_id, user) or await results_published(event_id)
