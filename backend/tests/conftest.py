"""Pytest fixtures. Environment paths are configured before the app import."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

import tests.paths  # noqa: F401  (sets OUTPUTS_DIR before app import)
from app.main import app
from app.services import job_store
from app.services.export_service import export_service
from app.services.queue_service import queue_service


class ApiClient:
    def __init__(self, inner: TestClient) -> None:
        self.inner = inner
        self.app = inner.app
        self.user_id = "user-test"
        self.role = "ADMIN"

    def _headers(self, headers: dict | None) -> dict:
        merged = {
            "X-Internal-Secret": "test-internal-secret",
            "X-User-Id": self.user_id,
            "X-User-Role": self.role,
        }
        if headers:
            merged.update(headers)
        return merged

    def get(self, url: str, **kwargs):
        kwargs["headers"] = self._headers(kwargs.get("headers"))
        return self.inner.get(url, **kwargs)

    def post(self, url: str, **kwargs):
        kwargs["headers"] = self._headers(kwargs.get("headers"))
        return self.inner.post(url, **kwargs)

    def delete(self, url: str, **kwargs):
        kwargs["headers"] = self._headers(kwargs.get("headers"))
        return self.inner.delete(url, **kwargs)


def _reset_jobs() -> None:
    with queue_service._lock:
        queue_service._jobs.clear()
    export_service.reset()
    job_store.clear()


@pytest.fixture
def api():
    _reset_jobs()
    with TestClient(app) as client:
        yield ApiClient(client)
    _reset_jobs()


@pytest.fixture
def raw_api():
    with TestClient(app) as client:
        yield client
