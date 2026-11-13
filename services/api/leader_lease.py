"""Run background jobs in exactly one worker process.

With several workers (gunicorn -w N, or several instances), each one runs the startup code, so the
reminder scheduler and queue workers would all run N times and send N copies of every reminder.
Every worker calls run_when_leader(); the one that holds a lease document in MongoDB runs the jobs,
renews the lease every RENEW_SECONDS, and if it dies another worker takes over after LEASE_SECONDS.

RUN_BACKGROUND_JOBS=off disables the jobs in a process entirely (e.g. on extra API-only instances).
"""
from __future__ import annotations

import asyncio
import logging
import os
import socket
import uuid
from datetime import datetime, timedelta, timezone
from typing import Awaitable, Callable

logger = logging.getLogger("leader_lease")

LEASE_ID = "background_jobs"
LEASE_SECONDS = 90
RENEW_SECONDS = 30
OWNER = f"{socket.gethostname()}:{os.getpid()}:{uuid.uuid4().hex[:6]}"


def background_jobs_enabled() -> bool:
    return os.getenv("RUN_BACKGROUND_JOBS", "on").strip().lower() not in ("0", "false", "off", "no")


async def _try_acquire(col) -> bool:
    from pymongo.errors import DuplicateKeyError
    now = datetime.now(timezone.utc)
    try:
        doc = await col.find_one_and_update(
            {"_id": LEASE_ID, "$or": [{"owner": OWNER}, {"expires_at": {"$lt": now}}]},
            {"$set": {"owner": OWNER, "expires_at": now + timedelta(seconds=LEASE_SECONDS), "renewed_at": now}},
            upsert=True,
            return_document=True,
        )
        return bool(doc and doc.get("owner") == OWNER)
    except DuplicateKeyError:
        return False  # another worker holds an unexpired lease (the upsert lost the race)


async def run_when_leader(start_jobs: Callable[[], Awaitable[None]]) -> None:
    """Loop forever: acquire/renew the lease; call start_jobs() once, the first time we lead."""
    if not background_jobs_enabled():
        logger.info("RUN_BACKGROUND_JOBS is off: background jobs disabled in this process")
        return
    from db import db
    col = db.db["leases"]
    started = False
    while True:
        try:
            leading = await _try_acquire(col)
            if leading and not started:
                logger.info(f"Background jobs leader: {OWNER}")
                await start_jobs()
                started = True
            elif not leading and started:
                # Lost the lease (e.g. a long pause); jobs already running here keep going until restart,
                # but this is rare enough to only log.
                logger.warning("Background jobs lease lost by this worker")
        except Exception as e:
            logger.error(f"Lease check failed: {e}")
        await asyncio.sleep(RENEW_SECONDS)
