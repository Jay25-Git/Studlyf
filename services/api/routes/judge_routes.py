from bson import ObjectId
from fastapi import APIRouter, HTTPException, Body, Query, Depends
from auth_institution import get_auth_user
from services.judge_service import (
    create_judge,
    get_all_judges,
    assign_judge_to_submission,
    send_judge_panel_invitation_email,
    get_judge_invitation_details,
    respond_judge_invitation,
)
from services.score_service import submit_score, get_scores_for_submission

router = APIRouter(prefix="/api/judges", tags=["Judges"])
portal_router = APIRouter(prefix="/api/judge-portal", tags=["Judge Portal"])


def _is_admin(user: dict) -> bool:
    return str(user.get("role") or "").lower() in ("admin", "super_admin")


def _require_organizer(user: dict) -> str:
    """Judges are managed by organizers (institution role), admins, or a student host (their personal
    hosting workspace). Returns the caller's workspace id."""
    if _is_admin(user):
        return str(user.get("institution_id") or "")
    if str(user.get("role") or "").lower() != "institution" and user.get("host_workspace_id"):
        return str(user["host_workspace_id"])
    if str(user.get("role") or "").lower() != "institution" or not user.get("institution_id"):
        raise HTTPException(status_code=403, detail="Only organizers can manage judges")
    return str(user["institution_id"])


async def _owned_judge(judge_id: str, user: dict) -> dict:
    from db import judges_col
    inst_id = _require_organizer(user)
    try:
        judge = await judges_col.find_one({"_id": ObjectId(str(judge_id))})
    except Exception:
        judge = None
    if not judge:
        raise HTTPException(status_code=404, detail="Judge not found")
    if not _is_admin(user) and str(judge.get("institution_id") or "") != inst_id:
        raise HTTPException(status_code=403, detail="This judge belongs to another organizer")
    return judge


async def _submission_event_id(sid: str) -> str:
    """Event id of a submission id as the assign endpoints accept it (submission _id, team_id or user_id)."""
    from db import submission_data_col, submissions_col, registrations_col
    sid = str(sid)
    alternatives = [{"team_id": sid}, {"user_id": sid}, {"submission_id": sid}]
    if ObjectId.is_valid(sid):
        alternatives.insert(0, {"_id": ObjectId(sid)})
    for col in (submission_data_col, submissions_col, registrations_col):
        doc = await col.find_one({"$or": alternatives}, {"event_id": 1})
        if doc and doc.get("event_id"):
            return str(doc["event_id"])
    return ""


async def _assert_owns_submissions(submission_ids: list, user: dict) -> None:
    from auth_institution import assert_institution_owns_event
    checked = set()
    for sid in submission_ids or []:
        event_id = await _submission_event_id(sid)
        if not event_id:
            raise HTTPException(status_code=404, detail=f"Submission {sid} not found")
        if event_id not in checked:
            await assert_institution_owns_event(event_id, user)
            checked.add(event_id)

@router.post("")
@router.post("/")
async def add_judge(data: dict = Body(...), user: dict = Depends(get_auth_user)):
    inst_id = _require_organizer(user) or user.get("user_id")
    judge_data = {
        **data,
        "institution_id": inst_id,
        "is_test": data.get("is_test", False),
        "status": data.get("status") or "INVITED",
    }
    result = await create_judge(judge_data)

    email = str(data.get("email") or "").strip().lower()
    email_sent = False
    if email and not data.get("is_test", False) and not data.get("skip_email"):
        email_sent = await send_judge_panel_invitation_email(
            email,
            data.get("name") or data.get("full_name") or email,
            event_title=data.get("event_title") or "Studlyf Institutional Events",
            invitation_token=result.get("invitation_token") or "",
        )
    result["email_sent"] = email_sent
    return result

@router.get("")
@router.get("/")
async def list_judges(user: dict = Depends(get_auth_user)):
    inst_id = _require_organizer(user)
    judges = await get_all_judges()
    filtered = [
        j for j in judges
        if not j.get("is_test", False) and (_is_admin(user) or j.get("institution_id") == inst_id)
    ]
    return filtered

@router.post("/assign-round-robin")
async def assign_round_robin_route(
    submission_ids: list = Body(...),
    judge_ids: list = Body(...),
    max_per_judge: int = Body(0),
    user: dict = Depends(get_auth_user),
):
    from services.judge_service import assign_round_robin

    for jid in judge_ids or []:
        await _owned_judge(jid, user)
    await _assert_owns_submissions(submission_ids, user)

    cap = int(max_per_judge) if int(max_per_judge or 0) > 0 else 10_000
    return await assign_round_robin(submission_ids, judge_ids, max_per_judge=cap)


@router.post("/assign")
async def assign_judge(submission_id: str = Body(None), submission_ids: list = Body(None), judge_id: str = Body(...),
                       user: dict = Depends(get_auth_user)):
    from services.judge_service import assign_judge_to_multiple_submissions

    await _owned_judge(judge_id, user)
    await _assert_owns_submissions(submission_ids or [submission_id], user)
    
    try:
        print(f"DEBUG: Judge assignment request - submission_id: {submission_id}, submission_ids: {submission_ids}, judge_id: {judge_id}")
        
        if submission_ids:
            result = await assign_judge_to_multiple_submissions(submission_ids, judge_id)
        else:
            result = await assign_judge_to_multiple_submissions([submission_id], judge_id)
            
        print(f"DEBUG: Judge assignment completed: {result}")
        return result
        
    except HTTPException as he:
        print(f"DEBUG: HTTP Exception in judge assignment: {str(he)}")
        raise he
    except Exception as e:
        print(f"DEBUG: Unexpected error in judge assignment: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Judge assignment failed: {str(e)}")

@router.post("/remind")
async def remind_judges(submission_ids: list = Body(..., embed=True), user: dict = Depends(get_auth_user)):
    """One reminder email per judge, listing the selected submissions assigned to them."""
    import os
    from html import escape
    from auth_institution import assert_institution_owns_event
    from db import submission_data_col, submissions_col, hackathon_submissions_col, judges_col
    from services.email_service import send_notification_email

    _require_organizer(user)
    ids = list(dict.fromkeys(str(s) for s in submission_ids if s))
    if not ids:
        raise HTTPException(status_code=400, detail="Pick at least one submission")
    if len(ids) > 200:
        raise HTTPException(status_code=400, detail="Pick 200 submissions or fewer")

    allowed, judges, unassigned = set(), {}, 0
    for sid in ids:
        # The list shows a submission under its own id, its team's or its builder's
        by_id = [{"_id": ObjectId(sid)}] if ObjectId.is_valid(sid) else []
        doc = None
        for col, query in (
            (submission_data_col, by_id + [{"team_id": sid}, {"user_id": sid}, {"submission_id": sid}]),
            (submissions_col, by_id + [{"team_id": sid}]),
            (hackathon_submissions_col, by_id),
        ):
            doc = await col.find_one({"$or": query}) if query else None
            if doc:
                break
        if not doc:
            unassigned += 1  # a team with no submission yet has no judge either
            continue
        event_id = str(doc.get("event_id") or doc.get("hackathonId") or "")
        if event_id not in allowed:
            await assert_institution_owns_event(event_id, user)
            allowed.add(event_id)

        title = str(doc.get("title") or doc.get("project_title") or doc.get("team_name") or doc.get("teamName") or "Submission")
        found = {}
        for a in doc.get("assigned_judges") or []:
            if isinstance(a, dict) and a.get("email"):
                found[str(a["email"]).strip().lower()] = (a.get("name"), a.get("evaluation_url"))
        for jid in (doc.get("assigned_judge_id"), doc.get("assignedJudgeId")):
            if jid and ObjectId.is_valid(str(jid)):
                j = await judges_col.find_one({"_id": ObjectId(str(jid))})
                if j and j.get("email"):
                    found.setdefault(str(j["email"]).strip().lower(), (j.get("full_name") or j.get("name"), None))
        if not found:
            unassigned += 1
        for email, (name, url) in found.items():
            judges.setdefault(email, {"name": name, "items": []})["items"].append((title, url))

    portal = f"{os.getenv('FRONTEND_URL', 'https://studlyf.in').rstrip('/')}/#/judge-portal"
    sent = failed = 0
    for email, j in judges.items():
        rows = "".join(f'<li><a href="{escape(u)}">{escape(t)}</a></li>' if u else f"<li>{escape(t)}</li>" for t, u in j["items"])
        n = len(j["items"])
        ok = await send_notification_email(
            email, f"Reminder: {n} submission{'s' if n != 1 else ''} to evaluate",
            f'<p>Hi {escape(str(j["name"] or "there"))},</p><p>These submissions are assigned to you for evaluation:</p>'
            f'<ul>{rows}</ul><p><a href="{escape(portal)}">Open the judge portal</a></p><p>STUDLYF</p>')
        sent, failed = (sent + 1, failed) if ok else (sent, failed + 1)
    return {"sent": sent, "failed": failed, "unassigned": unassigned}


@router.post("/score")
async def score_submission(
    submission_id: str = Body(...), 
    judge_id: str = Body(...), 
    scores: dict = Body(...), 
    comments: str = Body(...),
    team_id: str = Body(default=""),
    event_id: str = Body(default=""),
    user: dict = Depends(get_auth_user),
):
    import asyncio
    from db import submissions_col, submission_data_col
    from auth_institution import assert_institution_owns_event
    from services.leaderboard_service import leaderboard_service
    from services.rubric import rubric_for, validate_scores
    from stage_access_control import auto_advance_participant_on_score

    # Organizers score from the event dashboard as themselves; judges use /api/v1/institution/judge/score
    judge_id = str(user.get("user_id") or "")
    sub_event_id = await _submission_event_id(submission_id)
    if not sub_event_id:
        raise HTTPException(status_code=404, detail="Submission not found")
    event = await assert_institution_owns_event(sub_event_id, user)
    event_id = sub_event_id
    sub = None
    if ObjectId.is_valid(submission_id):
        sub = await submission_data_col.find_one({"_id": ObjectId(submission_id)}, {"stage_id": 1})
    scores = validate_scores(scores, rubric_for(event, (sub or {}).get("stage_id")))

    result = await submit_score(submission_id, judge_id, scores, comments, team_id=team_id, event_id=event_id)
    rubric_sum = float(result.get("total_score") or 0)

    # 2. Resolve event_id if not provided in request
    if not event_id:
        for col in (submission_data_col, submissions_col):
            doc = await col.find_one({"_id": ObjectId(submission_id)}, {"event_id": 1})
            if doc and doc.get("event_id"):
                event_id = str(doc["event_id"])
                break

    # 3. Auto-advance participant if score meets shortlist threshold
    await auto_advance_participant_on_score(event_id, submission_id, rubric_sum)

    # 4. Refresh leaderboard in background
    async def _refresh():
        sub = await submissions_col.find_one({"_id": ObjectId(submission_id)})
        if sub: await leaderboard_service.calculate_event_leaderboard(sub.get("event_id"))
    asyncio.create_task(_refresh())

    return result

@router.get("/scores/{submission_id}")
async def view_scores(submission_id: str, user: dict = Depends(get_auth_user)):
    from auth_institution import assert_institution_owns_event
    event_id = await _submission_event_id(submission_id)
    if not event_id:
        raise HTTPException(status_code=404, detail="Submission not found")
    await assert_institution_owns_event(event_id, user)
    return await get_scores_for_submission(submission_id)

@router.delete("/{judge_id}")
async def delete_judge(judge_id: str, user: dict = Depends(get_auth_user)):
    from db import judges_col
    await _owned_judge(judge_id, user)
    result = await judges_col.delete_one({"_id": ObjectId(judge_id)})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Judge not found")
    return {"status": "success"}


@portal_router.get("/invitation-details")
async def portal_invitation_details(token: str = Query(...)):
    print(f"DEBUG: Received invitation-details request for token: '{token}'")
    try:
        result = await get_judge_invitation_details(token)
        print(f"DEBUG: Successfully found invitation for token: '{token}'")
        return result
    except LookupError:
        print(f"DEBUG: Invitation not found for token: '{token}'")
        raise HTTPException(status_code=404, detail="Invitation not found or expired")
    except ValueError as e:
        print(f"DEBUG: Value error for token: '{token}', error: {str(e)}")
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        print(f"DEBUG: Unexpected error for token: '{token}', error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@portal_router.post("/respond")
async def portal_respond_invitation(body: dict = Body(...)):
    token = str(body.get("token") or "").strip()
    if not token:
        raise HTTPException(status_code=400, detail="token is required")
    try:
        return await respond_judge_invitation(token=token, accept=bool(body.get("accept", True)))
    except LookupError:
        raise HTTPException(status_code=404, detail="Invitation not found or expired")
