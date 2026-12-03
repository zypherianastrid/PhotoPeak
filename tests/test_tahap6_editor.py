"""E2E Playwright verification for PhotoPeak Tahap 6: Photo Editor (Crop, Adjust, Filters)."""

from __future__ import annotations

import os
import subprocess
import sys
import time
import traceback
import urllib.request
from pathlib import Path

from playwright.sync_api import Page, expect, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
BASE_URL = "http://127.0.0.1:1420"


def wait_for_server(url: str, timeout_s: float = 20.0) -> None:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.5) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.25)
    raise TimeoutError(f"Vite dev server did not respond at {url} within {timeout_s}s")


def start_vite() -> subprocess.Popen[bytes]:
    npm_cmd = "npm.cmd" if os.name == "nt" else "npm"
    return subprocess.Popen(
        [npm_cmd, "run", "dev"],
        cwd=str(ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )


def assert_no_native_interactive(page: Page) -> None:
    forbidden = page.locator(
        "button, input, select, textarea, option, dialog, details, progress"
    )
    assert forbidden.count() == 0, f"Found forbidden native elements: {forbidden.count()}"


def run_tests() -> None:
    proc = start_vite()
    try:
        wait_for_server(BASE_URL)
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 1280, "height": 800})
            errors: list[str] = []
            page.on("pageerror", lambda err: errors.append(str(err)))

            page.goto(BASE_URL, wait_until="networkidle")

            # Open Viewer -> Enter Editor via Edit button
            page.locator("[data-testid^='photo-tile-']").first.dblclick()
            expect(page.get_by_test_id("viewer-view")).to_be_visible()
            page.get_by_test_id("viewer-edit-btn").click()
            expect(page.get_by_test_id("editor-view")).to_be_visible()
            assert_no_native_interactive(page)

            # Verify Editor canvas & Adjust tab default
            expect(page.get_by_test_id("editor-preview-canvas")).to_be_visible()
            expect(page.get_by_test_id("editor-tab-adjust")).to_have_attribute("aria-selected", "true")

            # Auto Enhance + Exposure slider + Undo/Redo
            exp_slider = page.get_by_test_id("adj-slider-exposure")
            exp_slider.focus()
            page.keyboard.press("ArrowRight")
            assert exp_slider.get_attribute("aria-valuenow") != "0"

            page.get_by_test_id("editor-undo-btn").click()
            assert exp_slider.get_attribute("aria-valuenow") == "0"
            page.get_by_test_id("editor-redo-btn").click()
            assert exp_slider.get_attribute("aria-valuenow") != "0"

            page.get_by_test_id("editor-auto-enhance").click()

            # Expand Color & Detail sections (HSL + Tone Curve + Clarity/Vignette)
            page.get_by_test_id("adj-section-color").click()
            expect(page.get_by_test_id("tone-curve-canvas")).to_be_visible()
            page.get_by_test_id("editor-auto-wb").click()

            page.get_by_test_id("adj-section-detail").click()
            expect(page.get_by_test_id("adj-slider-clarity")).to_be_visible()

            # Switch to Filter tab -> verify 18 presets + select Vivid
            page.get_by_test_id("editor-tab-filter").click()
            expect(page.locator("[data-testid^='filter-preset-']")).to_have_count(18)
            page.get_by_test_id("filter-preset-vivid").click()

            # Switch to Potong tab -> aspect preset + straighten + rotate
            page.get_by_test_id("editor-tab-crop").click()
            expect(page.get_by_test_id("crop-overlay")).to_be_visible()
            page.get_by_test_id("crop-ratio-16:9").click()
            page.get_by_test_id("crop-rotate-cw").click()

            # Switch back to Atur & toggle Bandingkan split view for Editor.dc.html screenshot
            page.get_by_test_id("editor-tab-adjust").click()
            page.get_by_test_id("editor-compare-btn").click()
            expect(page.get_by_test_id("editor-split-handle")).to_be_visible()

            assert_no_native_interactive(page)
            artifacts_dir = ROOT / "tests" / ".artifacts"
            artifacts_dir.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(artifacts_dir / "tahap6-editor.png"))

            # Cancel with dirty state prompts confirmation dialog (Buang -> back to Viewer)
            page.get_by_test_id("editor-cancel-btn").click()
            expect(page.get_by_test_id("editor-unsaved-dialog")).to_be_visible()
            page.get_by_test_id("editor-discard-btn").click()
            expect(page.get_by_test_id("viewer-view")).to_be_visible()

            assert not errors, f"Uncaught page errors: {errors}"
            browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    print("ALL TAHAP 6 PLAYWRIGHT CHECKS PASSED")


if __name__ == "__main__":
    try:
        run_tests()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
