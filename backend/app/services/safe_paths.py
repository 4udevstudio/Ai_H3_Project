"""Resolve media paths so they cannot leave an outputs subdirectory."""
from __future__ import annotations

from pathlib import Path


class UnsafePath(ValueError):
    pass


def resolve_inside(base: Path, relative: str) -> Path:
    raw = str(relative or "").strip().replace("\\", "/")
    if not raw or "\x00" in raw or raw.startswith(("/", "~")):
        raise UnsafePath("unsafe path")
    rel = Path(raw.lstrip("/"))
    if rel.is_absolute() or ".." in rel.parts or any(part in {"", "."} for part in rel.parts):
        raise UnsafePath("unsafe path")
    root = base.resolve()
    target = (root / rel).resolve()
    if target == root or not target.is_relative_to(root):
        raise UnsafePath("unsafe path")
    return target


def resolve_under_outputs(outputs: Path, relative: str, *allowed_top: str) -> Path:
    target = resolve_inside(outputs, relative)
    root = outputs.resolve()
    allowed = {(root / name).resolve() for name in allowed_top}
    if not any(target.is_relative_to(directory) for directory in allowed):
        raise UnsafePath("unsafe path")
    return target
