"""Identity forwarded by the Next.js proxy. Missing headers are not an admin."""
from __future__ import annotations

import os

from fastapi import Request
from fastapi.responses import JSONResponse

from app.services.job_store import job_store


def actor_from_request(request: Request) -> tuple[str | None, str]:
    user_id = (request.headers.get("x-user-id") or "").strip() or None
    role = (request.headers.get("x-user-role") or "").strip().upper()
    if role not in {"ADMIN", "USER"}:
        role = "USER"
    return user_id, role


def can_access_job(owner_id: str | None, user_id: str | None, role: str) -> bool:
    if role == "ADMIN":
        return True
    if user_id:
        return owner_id == user_id
    return owner_id is None


def job_limit() -> int:
    raw = os.environ.get("MAX_ACTIVE_JOBS_PER_USER", "3").strip() or "3"
    try:
        return max(1, int(raw))
    except ValueError:
        return 3


def job_limit_response(user_id: str | None) -> JSONResponse | None:
    if not user_id:
        return None
    limit = job_limit()
    active = job_store.count_active(user_id)
    if active >= limit:
        return JSONResponse(
            status_code=429,
            content={"error": "job_limit", "limit": limit, "active": active},
        )
    return None
