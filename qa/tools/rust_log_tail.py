"""Rust stdout/stderr log tailer and panic/error scanner."""

from __future__ import annotations

from pathlib import Path

PANIC_PATTERNS = (
    "panicked at",
    "thread '",
    "stack backtrace:",
    "fatal runtime error",
)


def scan_rust_log(log_path: Path) -> dict:
    if not log_path.exists():
        return {"exists": False, "panics": [], "errors": []}
    text = log_path.read_text(encoding="utf-8", errors="replace")
    panics = []
    errors = []
    for i, line in enumerate(text.splitlines(), start=1):
        low = line.lower()
        if any(p in low for p in PANIC_PATTERNS):
            panics.append(f"L{i}: {line}")
        elif "error:" in low or "failed to" in low:
            # Ignore expected cargo/vite non-fatal noise if needed, record for review
            errors.append(f"L{i}: {line}")
    return {"exists": True, "panics": panics, "errors": errors[:50]}
