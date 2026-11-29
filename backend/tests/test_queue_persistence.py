"""Secret gate, durable queue, and per-user limit."""
from app.services import job_store
from app.services.queue_service import queue_service


def test_secret_required(raw_api):
    assert raw_api.get("/health").status_code == 200
    denied = raw_api.get("/")
    assert denied.status_code == 401
    assert denied.json()["error"] == "unauthorized"


def test_queued_survives_restart_and_running_is_failed(api, monkeypatch):
    monkeypatch.setattr("app.services.queue_service.process_job", lambda job: None)
    queue_service.stop_worker()
    created = api.post(
        "/jobs/generate-scene",
        json={"prompt": "persist me", "mode": "T2V", "gguf": False, "duration": 5},
    )
    assert created.status_code == 200, created.text
    job_id = created.json()["job_id"]
    stored = job_store.get(job_id)
    assert stored["status"] == "queued"
    assert stored["user_id"] == "user-test"

    with queue_service._lock:
        queue_service._jobs.clear()
    queue_service.restore_queued(job_store.list_status("queued", "generate"))
    assert queue_service.get_job(job_id)["status"] == "PENDING"

    job_store.upsert(
        job_id="was-running",
        kind="generate",
        user_id="user-test",
        status="running",
        progress=40,
        error=None,
        payload={"prompt": "x", "type": "T2V"},
    )
    assert job_store.fail_interrupted() >= 1
    failed = job_store.get("was-running")
    assert failed["status"] == "failed"
    assert "interrupted" in failed["error"]


def test_job_limit_and_owner_scope(api, monkeypatch):
    monkeypatch.setenv("MAX_ACTIVE_JOBS_PER_USER", "1")
    monkeypatch.setattr("app.services.queue_service.process_job", lambda job: None)
    queue_service.stop_worker()
    first = api.post(
        "/jobs/generate-scene",
        json={"prompt": "one", "mode": "T2V", "gguf": False, "duration": 5},
    )
    assert first.status_code == 200, first.text
    second = api.post(
        "/jobs/generate-scene",
        json={"prompt": "two", "mode": "T2V", "gguf": False, "duration": 5},
    )
    assert second.status_code == 429
    body = second.json()
    assert body == {"error": "job_limit", "limit": 1, "active": 1}

    api.role = "USER"
    api.user_id = "someone-else"
    assert api.get(f"/jobs/{first.json()['job_id']}").status_code == 404
    api.role = "ADMIN"
    api.user_id = "user-test"
    assert api.get(f"/jobs/{first.json()['job_id']}").status_code == 200
