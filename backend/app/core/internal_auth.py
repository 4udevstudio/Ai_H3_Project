"""Shared secret between Next.js and FastAPI. The browser never sees it."""
from __future__ import annotations

import hashlib
import hmac
import os

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse


OPEN_PATHS = {"/health"}


def configured_secret() -> str:
    return (os.environ.get("BACKEND_INTERNAL_SECRET") or os.environ.get("INTERNAL_API_SECRET") or "").strip()


def dev_insecure() -> bool:
    return os.environ.get("REELFIRE_DEV_INSECURE", "").strip() == "1"


def require_secret_configured() -> None:
    if configured_secret() or dev_insecure():
        return
    raise RuntimeError(
        "BACKEND_INTERNAL_SECRET is not set. Refusing to start. "
        "Set BACKEND_INTERNAL_SECRET, or set REELFIRE_DEV_INSECURE=1 for local development only."
    )


def secrets_match(provided: str, expected: str) -> bool:
    """Compare digests so the check does not leak the secret length."""
    left = hashlib.sha256(provided.encode("utf-8")).digest()
    right = hashlib.sha256(expected.encode("utf-8")).digest()
    return hmac.compare_digest(left, right)


class InternalSecretMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        if request.url.path in OPEN_PATHS:
            return await call_next(request)

        expected = configured_secret()
        if not expected:
            if dev_insecure():
                return await call_next(request)
            return JSONResponse(status_code=401, content={"error": "unauthorized"})

        provided = request.headers.get("x-internal-secret") or ""
        if not secrets_match(provided, expected):
            return JSONResponse(status_code=401, content={"error": "unauthorized"})
        return await call_next(request)
