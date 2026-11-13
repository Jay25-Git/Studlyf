"""Uploaded files kept in MongoDB GridFS, so they survive redeploys and work with several servers.

Files are addressed by a random key (not the ObjectId, which is partly predictable), so a link
is only as shareable as the old random filenames under /uploads were.
"""
from __future__ import annotations

import secrets
from typing import Optional, Tuple

from fastapi import HTTPException


def _bucket():
    from db import _get_gridfs_bucket
    bucket = _get_gridfs_bucket()
    if bucket is None:
        raise HTTPException(status_code=503, detail="File storage is not available")
    return bucket


async def save_file(data: bytes, filename: str, content_type: str, **metadata) -> str:
    """Store bytes; returns the key used to fetch them again."""
    key = secrets.token_urlsafe(18)
    await _bucket().upload_from_stream(
        filename or "file",
        data,
        metadata={"key": key, "content_type": content_type or "application/octet-stream", **metadata},
    )
    return key


async def load_file(key: str) -> Tuple[bytes, str, str, dict]:
    """Return (data, content_type, filename, metadata) or raise 404."""
    from db import db
    meta_doc: Optional[dict] = await db.db["stage_files.files"].find_one({"metadata.key": str(key)})
    if not meta_doc:
        raise HTTPException(status_code=404, detail="File not found")
    stream = await _bucket().open_download_stream(meta_doc["_id"])
    data = await stream.read()
    meta = meta_doc.get("metadata") or {}
    return data, meta.get("content_type") or "application/octet-stream", meta_doc.get("filename") or "file", meta
