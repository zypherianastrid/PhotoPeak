"""Screenshot helper with baseline capture and visual diff reporting."""

from __future__ import annotations

from pathlib import Path
from playwright.sync_api import Page

ROOT = Path(__file__).resolve().parent.parent.parent
SCREENSHOTS_DIR = ROOT / "qa" / "screenshots"
BASELINE_DIR = ROOT / "qa" / "baseline"


def capture(page: Page, name: str, save_baseline_if_missing: bool = True) -> Path:
    SCREENSHOTS_DIR.mkdir(parents=True, exist_ok=True)
    BASELINE_DIR.mkdir(parents=True, exist_ok=True)
    out_path = SCREENSHOTS_DIR / f"{name}.png"
    page.screenshot(path=str(out_path))
    baseline_path = BASELINE_DIR / f"{name}.png"
    if save_baseline_if_missing and not baseline_path.exists():
        baseline_path.write_bytes(out_path.read_bytes())
    return out_path
