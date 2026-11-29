"""Request actor and per-user job limit."""
from __future__ import annotations

import os

from fastapi import Request
from fastapi.responses import JSONResponse


def actor_from(request: Request) -> tuple[str | None, bool]:
    user_id = (request.headers.get("x-user-id") or "").strip() or None
    is_admin = (request.headers.get("x-user-role") or "").strip().upper() == "ADMIN"
    return user_id, is_admin


def can_see(owner: str | None, user_id: str | None, is_admin: bool) -> bool:
    if is_admin:
        return True
    if not owner:
        return user_id is None
    return owner == user_id


def job_limit_response(user_id: str | None) -> JSONResponse | None:
    if not user_id:
        return None
    try:
        limit = int(os.environ.get("MAX_ACTIVE_JOBS_PER_USER") or "3")
    except ValueError:
        limit = 3
    limit = max(1, limit)
    from app.services.job_store import count_active

    active = count_active(user_id)
    if active >= limit:
        return JSONResponse(
            status_code=429,
            content={"error": "job_limit", "limit": limit, "active": active},
        )
    return None
