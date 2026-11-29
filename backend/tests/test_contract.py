"""Frontend contract: admin connection changes, path confinement, scoped clear."""
from __future__ import annotations

import json
import time

from app.core import config
from app.services import comfyui_client
from app.core.config import get_connection_snapshot
from tests.paths import OUTPUTS


def test_connection_is_admin_only_and_hides_secrets(api, monkeypatch):
    monkeypatch.setenv("CF_ACCESS_CLIENT_SECRET", "cf-secret-do-not-leak")
    monkeypatch.setenv("CF_ACCESS_CLIENT_ID", "cf-id-do-not-leak")
    monkeypatch.setattr(config, "COMFYUI_AUTH_TOKEN", "bearer-do-not-leak")
    monkeypatch.setattr("app.core.config._persist_connection_to_config_json", lambda: None)

    snapshot = api.get("/api/system/connection")
    assert snapshot.status_code == 200
    text = snapshot.text
    assert "cf-secret-do-not-leak" not in text
    assert "cf-id-do-not-leak" not in text
    assert "bearer-do-not-leak" not in text

    user = {"X-User-Id": "user", "X-User-Role": "USER"}
    denied = api.post("/api/system/connection", headers=user, json={"base_url": "https://evil.example"})
    assert denied.status_code == 403
    assert denied.json()["error"] == "admin_only"
    denied_test = api.post("/api/system/connection/test", headers=user, json={"base_url": "https://evil.example"})
    assert denied_test.status_code == 403
    assert denied_test.json()["error"] == "admin_only"

    bad = api.post(
        "/api/system/connection",
        headers={"X-User-Id": "admin", "X-User-Role": "ADMIN"},
        json={"base_url": "file:///etc/passwd"},
    )
    assert bad.status_code == 400
    assert bad.json()["error"] == "invalid_url"


def test_cf_access_headers_only_for_the_pinned_host(monkeypatch):
    monkeypatch.setenv("CF_ACCESS_CLIENT_ID", "client-id")
    monkeypatch.setenv("CF_ACCESS_CLIENT_SECRET", "client-secret")
    monkeypatch.setattr(config, "COMFYUI_CF_PINNED_HOST", "comfy.4udevstudio.com")
    pinned = comfyui_client.comfy_auth_headers("wss://comfy.4udevstudio.com/ws?clientId=1")
    assert pinned["CF-Access-Client-Id"] == "client-id"
    other = comfyui_client.comfy_auth_headers("https://evil.example/system_stats")
    assert "CF-Access-Client-Id" not in other
    assert "CF-Access-Client-Secret" not in other
    assert "client-secret" not in json.dumps(get_connection_snapshot())


def test_frames_and_media_stay_inside_outputs(api):
    frame = OUTPUTS / "frames" / "safe.jpg"
    frame.write_bytes(b"\xff\xd8\xff")
    outside = OUTPUTS.parent / "secret.txt"
    outside.write_text("nope", encoding="utf-8")
    link = OUTPUTS / "frames" / "escape.jpg"
    if link.exists() or link.is_symlink():
        link.unlink()
    link.symlink_to(outside)

    ok = api.get("/api/system/frames/file", params={"path": "frames/safe.jpg"})
    assert ok.status_code == 200
    escaped = api.get("/api/system/frames/file", params={"path": "frames/escape.jpg"})
    assert escaped.status_code == 400
    assert b"nope" not in escaped.content
    traversal = api.post("/api/media/delete", json={"path": "videos/../../secret.txt"})
    assert traversal.status_code == 400
    assert outside.is_file()
    link.unlink()
    outside.unlink()


def test_clear_finished_is_per_user(api, monkeypatch):
    def finish(job):
        job.status = "DONE"
        job.progress = 100

    monkeypatch.setattr("app.services.queue_service.process_job", finish)
    owner = {"X-User-Id": "owner", "X-User-Role": "USER"}
    other = {"X-User-Id": "other", "X-User-Role": "USER"}
    body = {"prompt": "clip", "type": "T2V", "resolution": "0.5 MP"}
    mine = api.post("/api/generations", headers=owner, json=body)
    theirs = api.post("/api/generations", headers=other, json={**body, "prompt": "other clip"})
    assert mine.status_code == 200, mine.text
    assert theirs.status_code == 200, theirs.text
    deadline = time.monotonic() + 3
    while time.monotonic() < deadline:
        left = api.get(f"/api/generations/{mine.json()['id']}", headers=owner)
        right = api.get(f"/api/generations/{theirs.json()['id']}", headers=other)
        if left.json().get("status") in {"DONE", "FAILED"} and right.json().get("status") in {"DONE", "FAILED"}:
            break
        time.sleep(0.05)
    cleared = api.post("/api/generations/clear-finished", headers=owner)
    assert cleared.status_code == 200
    assert cleared.json()["deleted"] == 1
    still = api.get(f"/api/generations/{theirs.json()['id']}", headers=other)
    assert still.status_code == 200
    hidden = api.get(f"/api/generations/{mine.json()['id']}", headers=other)
    assert hidden.status_code == 404
