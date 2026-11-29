"""Durable generate/export queue in SQLite. Not the app Postgres.

Jobs left running when the process dies are marked failed
("interrupted by process restart"). Queued jobs are reloaded.
"""
from __future__ import annotations

import json
import os
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

_LOCK = threading.RLock()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def db_path() -> Path:
    raw = os.environ.get("JOB_DB_PATH", "").strip()
    if raw:
        return Path(raw)
    return Path(__file__).resolve().parents[2] / "data" / "jobs.sqlite"


def _connect() -> sqlite3.Connection:
    path = db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS jobs (
            id TEXT PRIMARY KEY,
            kind TEXT NOT NULL,
            user_id TEXT,
            status TEXT NOT NULL,
            progress INTEGER NOT NULL DEFAULT 0,
            error TEXT,
            payload TEXT NOT NULL,
            video_path TEXT,
            last_frame_path TEXT,
            output_path TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
        """
    )
    conn.execute("CREATE INDEX IF NOT EXISTS jobs_user_status ON jobs(user_id, status)")
    return conn


def _as_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "kind": row["kind"],
        "user_id": row["user_id"],
        "status": row["status"],
        "progress": row["progress"],
        "error": row["error"],
        "payload": json.loads(row["payload"] or "{}"),
        "video_path": row["video_path"],
        "last_frame_path": row["last_frame_path"],
        "output_path": row["output_path"],
    }


def upsert(**fields: Any) -> None:
    now = _now()
    job_id = fields["job_id"]
    with _LOCK:
        conn = _connect()
        try:
            existing = conn.execute("SELECT created_at FROM jobs WHERE id = ?", (job_id,)).fetchone()
            created = existing["created_at"] if existing else now
            conn.execute(
                """
                INSERT INTO jobs (
                    id, kind, user_id, status, progress, error, payload,
                    video_path, last_frame_path, output_path, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    kind=excluded.kind, user_id=excluded.user_id, status=excluded.status,
                    progress=excluded.progress, error=excluded.error, payload=excluded.payload,
                    video_path=excluded.video_path, last_frame_path=excluded.last_frame_path,
                    output_path=excluded.output_path, updated_at=excluded.updated_at
                """,
                (
                    job_id,
                    fields["kind"],
                    fields.get("user_id"),
                    fields["status"],
                    int(fields.get("progress") or 0),
                    fields.get("error"),
                    json.dumps(fields.get("payload") or {}),
                    fields.get("video_path"),
                    fields.get("last_frame_path"),
                    fields.get("output_path"),
                    created,
                    now,
                ),
            )
            conn.commit()
        finally:
            conn.close()


def get(job_id: str) -> dict[str, Any] | None:
    with _LOCK:
        conn = _connect()
        try:
            row = conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
        finally:
            conn.close()
    return _as_dict(row) if row else None


def list_status(status: str, kind: str | None = None) -> list[dict[str, Any]]:
    with _LOCK:
        conn = _connect()
        try:
            if kind:
                rows = conn.execute(
                    "SELECT * FROM jobs WHERE status = ? AND kind = ? ORDER BY created_at",
                    (status, kind),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM jobs WHERE status = ? ORDER BY created_at", (status,)
                ).fetchall()
        finally:
            conn.close()
    return [_as_dict(row) for row in rows]


def count_active(user_id: str) -> int:
    with _LOCK:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT COUNT(*) AS n FROM jobs WHERE user_id = ? AND status IN ('queued', 'running')",
                (user_id,),
            ).fetchone()
        finally:
            conn.close()
    return int(row["n"] if row else 0)


def fail_interrupted() -> int:
    now = _now()
    with _LOCK:
        conn = _connect()
        try:
            cur = conn.execute(
                """
                UPDATE jobs SET status='failed', error='interrupted by process restart',
                    progress=100, updated_at=? WHERE status='running'
                """,
                (now,),
            )
            conn.commit()
            return cur.rowcount
        finally:
            conn.close()


def clear() -> None:
    with _LOCK:
        conn = _connect()
        try:
            conn.execute("DELETE FROM jobs")
            conn.commit()
        finally:
            conn.close()


def public_view(row: dict[str, Any]) -> dict[str, Any]:
    from app.services.film_paths import media_url

    video = row.get("video_path")
    frame = row.get("last_frame_path")
    output = row.get("output_path")
    return {
        "status": row.get("status") or "failed",
        "progress": max(0, min(100, int(row.get("progress") or 0))),
        "error": row.get("error") if row.get("status") == "failed" else None,
        "video_path": video,
        "video_url": media_url(video),
        "last_frame_path": frame,
        "last_frame_url": media_url(frame),
        "output_path": output,
        "output_url": media_url(output),
    }


def save_queue_job(job: Any) -> None:
    status = {
        "PENDING": "queued",
        "RUNNING": "running",
        "DONE": "done",
        "FAILED": "failed",
        "CANCELLED": "failed",
    }.get(getattr(job, "status", ""), "failed")
    upsert(
        job_id=job.id,
        kind="generate",
        user_id=getattr(job, "user_id", None),
        status=status,
        progress=int(getattr(job, "progress", 0) or 0),
        error=getattr(job, "error", None),
        payload={
            "prompt": job.prompt,
            "type": job.type,
            "resolution": job.resolution,
            "aspect_ratio": job.aspect_ratio,
            "steps": job.steps,
            "seed": job.seed,
            "duration_seconds": job.duration_seconds,
            "negative_prompt": job.negative_prompt,
            "task_adapter": job.task_adapter,
            "lora_used": job.lora_used,
            "reference_names": list(job.reference_names or []),
            "audio_reference_names": list(job.audio_reference_names or []),
            "first_frame_name": job.first_frame_name,
            "last_frame_name": job.last_frame_name,
        },
        video_path=getattr(job, "video_path", None),
        last_frame_path=getattr(job, "last_frame_path", None),
    )


def save_export_job(job: Any) -> None:
    clips = [
        {
            "path": str(clip.path),
            "order": clip.order,
            "transition": clip.transition,
            "transition_duration": clip.transition_duration,
            "index": clip.index,
        }
        for clip in job.clips
    ]
    upsert(
        job_id=job.id,
        kind="export",
        user_id=getattr(job, "user_id", None),
        status=job.status,
        progress=int(job.progress or 0),
        error=job.error,
        payload={
            "clips": clips,
            "audio_path": str(job.audio_path) if job.audio_path else None,
            "audio_volume": job.audio_volume,
            "width": job.width,
            "height": job.height,
            "fps": job.fps,
        },
        video_path=job.output_path,
        output_path=job.output_path,
    )
