"""Rubric score validation shared by every scoring endpoint."""
from __future__ import annotations

from typing import Optional

from fastapi import HTTPException


def rubric_for(event: Optional[dict], stage_id: Optional[str] = None) -> list:
    """The criteria a submission is scored against: the stage's own rubric if it has one, else the event's."""
    if not event:
        return []
    if stage_id:
        for stage in event.get("stages") or []:
            if str(stage.get("id")) == str(stage_id) and stage.get("judging_criteria"):
                return [c for c in stage["judging_criteria"] if isinstance(c, dict)]
    return [c for c in (event.get("judging_criteria") or []) if isinstance(c, dict)]


def _max_points(criterion: dict) -> float:
    try:
        return float(criterion.get("max_points") or criterion.get("max_score") or 10)
    except (TypeError, ValueError):
        return 10.0


def validate_scores(raw: dict, criteria: list) -> dict:
    """Return {criterion name: score} or raise 400.

    Every key must be a criterion of the rubric and every score must be between 0 and that
    criterion's max_points. Criteria left out count as 0. Without a rubric, scores just have
    to be non-negative numbers.
    """
    if not isinstance(raw, dict):
        raise HTTPException(status_code=400, detail="scores must be an object of {criterion: points}")
    scores = {}
    for key, value in raw.items():
        try:
            scores[str(key)] = float(value)
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail=f"Score for '{key}' must be a number")

    if not criteria:
        bad = [k for k, v in scores.items() if v < 0]
        if bad:
            raise HTTPException(status_code=400, detail=f"Scores cannot be negative: {', '.join(bad)}")
        return scores

    limits = {}
    for i, c in enumerate(criteria):
        name = str(c.get("name") or c.get("label") or c.get("id") or f"Criterion {i + 1}")
        limits[name] = _max_points(c)
        if c.get("id"):
            limits.setdefault(str(c["id"]), limits[name])
    unknown = [k for k in scores if k not in limits]
    if unknown:
        raise HTTPException(status_code=400, detail=f"Not part of this rubric: {', '.join(unknown)}")
    for key, value in scores.items():
        if value < 0 or value > limits[key]:
            raise HTTPException(status_code=400, detail=f"'{key}' must be between 0 and {limits[key]:g}")
    return scores
