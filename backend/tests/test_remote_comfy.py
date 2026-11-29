"""Cloudflare Access headers, remote upload, /view download, and websocket fallback."""
from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from app.core.config import get_connection_snapshot
from app.services import comfyui_client


class _Handler(BaseHTTPRequestHandler):
    seen: list[dict] = []

    def _record(self) -> None:
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length else b""
        type(self).seen.append(
            {
                "path": self.path.split("?")[0],
                "client_id": self.headers.get("CF-Access-Client-Id"),
                "client_secret": self.headers.get("CF-Access-Client-Secret"),
            }
        )
        self._raw = raw

    def do_GET(self) -> None:  # noqa: N802
        self._record()
        if self.path.startswith("/view"):
            payload = b"fake-mp4"
            self.send_response(200)
            self.send_header("Content-Type", "video/mp4")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        if self.path.startswith("/history/"):
            prompt_id = self.path.rsplit("/", 1)[-1]
            payload = json.dumps(
                {
                    prompt_id: {
                        "status": {"status_str": "success"},
                        "outputs": {"1": {"video": [{"filename": "out.mp4", "type": "output"}]}},
                    }
                }
            ).encode()
        else:
            payload = b'{"devices":[]}'
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_POST(self) -> None:  # noqa: N802
        self._record()
        if self.path.startswith("/upload/image"):
            payload = b'{"name":"uploaded.png","subfolder":""}'
        else:
            payload = b'{"prompt_id":"p1"}'
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, _format: str, *_args) -> None:
        return


@pytest.fixture
def fake_comfy(monkeypatch):
    _Handler.seen = []
    server = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    host, port = server.server_address
    base = f"http://{host}:{port}"
    monkeypatch.setenv("CF_ACCESS_CLIENT_ID", "cf-id")
    monkeypatch.setenv("CF_ACCESS_CLIENT_SECRET", "cf-secret")
    from app.core import config

    config.apply_connection_settings(mode="remote", base_url=base, persist=False)
    yield base
    config.apply_connection_settings(mode="local", base_url="http://127.0.0.1:9", persist=False)
    monkeypatch.delenv("CF_ACCESS_CLIENT_ID", raising=False)
    monkeypatch.delenv("CF_ACCESS_CLIENT_SECRET", raising=False)
    server.shutdown()


def test_http_calls_send_cloudflare_access_headers(fake_comfy, tmp_path):
    assert comfyui_client.get_system_stats() == {"devices": []}
    uploaded = comfyui_client.upload_image_bytes("frame.png", b"png", "image/png")
    assert uploaded["name"] == "uploaded.png"
    dest = tmp_path / "out.mp4"
    comfyui_client.download_output_file(
        {"filename": "out.mp4", "subfolder": "", "type": "output"}, dest
    )
    assert dest.read_bytes() == b"fake-mp4"
    paths = [item["path"] for item in _Handler.seen]
    assert "/system_stats" in paths
    assert "/upload/image" in paths
    assert "/view" in paths
    for item in _Handler.seen:
        assert item["client_id"] == "cf-id"
        assert item["client_secret"] == "cf-secret"


def test_websocket_sends_headers_and_history_fallback_works(fake_comfy, monkeypatch):
    captured = {}

    def explode(url, *, additional_headers=None, extra_headers=None, **kwargs):
        captured["url"] = url
        headers = additional_headers or extra_headers or {}
        captured["headers"] = dict(headers)
        raise ConnectionError("websocket blocked")

    monkeypatch.setattr(comfyui_client.websockets, "connect", explode)
    with pytest.raises(ConnectionError):
        comfyui_client.wait_for_completion("p1", "client", timeout=1)
    assert captured["url"].startswith("ws://")
    assert captured["headers"]["CF-Access-Client-Id"] == "cf-id"
    entry = comfyui_client.wait_for_history("p1", timeout=2)
    assert entry["outputs"]["1"]["video"][0]["filename"] == "out.mp4"


def test_headers_omitted_when_unset(monkeypatch):
    monkeypatch.delenv("CF_ACCESS_CLIENT_ID", raising=False)
    monkeypatch.delenv("CF_ACCESS_CLIENT_SECRET", raising=False)
    headers = comfyui_client.comfy_auth_headers()
    assert "CF-Access-Client-Id" not in headers
    snap = get_connection_snapshot()
    assert snap["cloudflare_access"] is False
    assert "secret" not in json.dumps(snap).lower() or "has_auth_token" in snap
