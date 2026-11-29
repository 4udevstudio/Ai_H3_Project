"""Pytest fixtures. Environment paths are configured before the app import."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

import tests.paths  # noqa: F401  (sets OUTPUTS_DIR before app import)
from app.main import app
from app.services.export_service import export_service
from app.services.job_store import job_store
from app.services.queue_service import queue_service

TEST_SECRET = "test-internal-secret"


class AuthedClient(TestClient):
    """Existing tests call FastAPI directly. Attach the internal secret for them."""

    def request(self, method, url, **kwargs):  # type: ignore[override]
        headers = dict(kwargs.pop("headers", None) or {})
        headers.setdefault("X-Internal-Secret", TEST_SECRET)
        kwargs["headers"] = headers
        return super().request(method, url, **kwargs)


def _reset_jobs() -> None:
    with queue_service._lock:
        queue_service._jobs.clear()
    export_service.reset()
    job_store.clear()


@pytest.fixture
def api():
    _reset_jobs()
    with AuthedClient(app) as client:
        yield client
    _reset_jobs()


@pytest.fixture
def raw_api():
    _reset_jobs()
    with TestClient(app) as client:
        yield client
    _reset_jobs()
