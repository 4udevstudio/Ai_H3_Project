"""
SQLite job bookkeeping for the compute process.

FastAPI still does not open PostgreSQL. This file is local to the API
machine (backend/data/jobs.db) and is gitignored.
"""
from __future__ import annotations

import json
import os
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ACTIVE_STATUSES = ("PENDING", "RUNNING", "queued", "running")
INTERRUPTED = "interrupted by restart"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def jobs_db_path() -> Path:
    raw = os.environ.get("JOBS_DB_PATH", "").strip()
    if raw:
        return Path(raw)
    return Path(__file__).resolve().parents[2] / "data" / "jobs.db"


class JobStore:
    def __init__(self, path: Path | None = None) -> None:
        self.path = path or jobs_db_path()
        self._lock = threading.RLock()
        self._conn: sqlite3.Connection | None = None

    def _db(self) -> sqlite3.Connection:
        if self._conn is None:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            conn = sqlite3.connect(str(self.path), check_same_thread=False)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS jobs (
                    id TEXT PRIMARY KEY,
                    user_id TEXT,
                    kind TEXT NOT NULL,
                    status TEXT NOT NULL,
                    progress INTEGER NOT NULL DEFAULT 0,
                    payload TEXT NOT NULL,
                    result TEXT,
                    error TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            conn.execute("CREATE INDEX IF NOT EXISTS idx_jobs_user_status ON jobs(user_id, status)")
            conn.commit()
            self._conn = conn
        return self._conn

    def upsert(
        self,
        *,
        job_id: str,
        user_id: str | None,
        kind: str,
        status: str,
        progress: int,
        payload: dict[str, Any] | str,
        result: dict[str, Any] | str | None = None,
        error: str | None = None,
        created_at: str | None = None,
    ) -> None:
        payload_text = payload if isinstance(payload, str) else json.dumps(payload, ensure_ascii=False, default=str)
        result_text = None if result is None else result if isinstance(result, str) else json.dumps(result, ensure_ascii=False, default=str)
        now = utc_now_iso()
        with self._lock:
            db = self._db()
            existing = db.execute("SELECT created_at, user_id FROM jobs WHERE id = ?", (job_id,)).fetchone()
            created = created_at or (existing["created_at"] if existing else now)
            owner = user_id if user_id is not None else (existing["user_id"] if existing else None)
            db.execute(
                """
                INSERT INTO jobs (id, user_id, kind, status, progress, payload, result, error, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    user_id = excluded.user_id,
                    kind = excluded.kind,
                    status = excluded.status,
                    progress = excluded.progress,
                    payload = excluded.payload,
                    result = excluded.result,
                    error = excluded.error,
                    updated_at = excluded.updated_at
                """,
                (job_id, owner, kind, status, int(progress), payload_text, result_text, error, created, now),
            )
            db.commit()

    def get(self, job_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._db().execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
        return dict(row) if row else None

    def delete(self, job_id: str) -> None:
        with self._lock:
            db = self._db()
            db.execute("DELETE FROM jobs WHERE id = ?", (job_id,))
            db.commit()

    def clear(self) -> None:
        with self._lock:
            db = self._db()
            db.execute("DELETE FROM jobs")
            db.commit()

    def list_kind(self, kind: str) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._db().execute(
                "SELECT * FROM jobs WHERE kind = ? ORDER BY created_at ASC",
                (kind,),
            ).fetchall()
        return [dict(row) for row in rows]

    def list_for_user(self, user_id: str | None, *, role: str) -> list[dict[str, Any]]:
        with self._lock:
            db = self._db()
            if role == "ADMIN":
                rows = db.execute("SELECT * FROM jobs ORDER BY created_at DESC").fetchall()
            elif user_id:
                rows = db.execute(
                    "SELECT * FROM jobs WHERE user_id = ? ORDER BY created_at DESC",
                    (user_id,),
                ).fetchall()
            else:
                rows = db.execute(
                    "SELECT * FROM jobs WHERE user_id IS NULL ORDER BY created_at DESC"
                ).fetchall()
        return [dict(row) for row in rows]

    def count_active(self, user_id: str) -> int:
        marks = ",".join("?" for _ in ACTIVE_STATUSES)
        with self._lock:
            row = self._db().execute(
                f"SELECT COUNT(*) AS n FROM jobs WHERE user_id = ? AND status IN ({marks})",
                (user_id, *ACTIVE_STATUSES),
            ).fetchone()
        return int(row["n"] if row else 0)

    def mark_interrupted(self, job_id: str) -> None:
        now = utc_now_iso()
        with self._lock:
            db = self._db()
            db.execute(
                """
                UPDATE jobs
                SET status = ?, error = ?, updated_at = ?
                WHERE id = ? AND status IN ('RUNNING', 'running')
                """,
                ("FAILED", INTERRUPTED, now, job_id),
            )
            db.commit()


job_store = JobStore()
