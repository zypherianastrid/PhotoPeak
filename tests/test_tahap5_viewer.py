"""E2E Playwright verification for PhotoPeak Tahap 5: Photo Viewer & Info Panel."""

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

            # Double-click a photo tile in gallery to enter Photo Viewer
            page.locator("[data-testid^='photo-tile-']").first.dblclick()
            expect(page.get_by_test_id("viewer-view")).to_be_visible()
            assert_no_native_interactive(page)

            # Verify header, filmstrip, and Info panel starts CLOSED by default
            expect(page.get_by_test_id("viewer-back-btn")).to_be_visible()
            expect(page.get_by_test_id("viewer-filmstrip")).to_be_visible()
            expect(page.get_by_test_id("viewer-info-panel")).to_be_hidden()

            # Navigation: Right arrow & filmstrip click
            title_before = page.get_by_test_id("viewer-filename").inner_text()
            page.keyboard.press("ArrowRight")
            title_after = page.get_by_test_id("viewer-filename").inner_text()
            assert title_after != title_before

            # Zoom: 1 (100%), +, 0 (fit), minimap removed
            assert page.get_by_test_id("viewer-minimap").count() == 0
            page.keyboard.press("1")
            expect(page.get_by_test_id("viewer-zoom-label")).to_contain_text("100%")
            assert page.get_by_test_id("viewer-minimap").count() == 0
            page.keyboard.press("0")
            expect(page.get_by_test_id("viewer-zoom-label")).to_have_attribute("data-zoom-mode", "fit")
            expect(page.get_by_test_id("viewer-zoom-label")).to_contain_text("%")

            # Rotate R & Favorite
            page.keyboard.press("r")
            assert page.get_by_test_id("viewer-canvas").get_attribute("data-rotation") == "90"

            # Toggle Info panel open with I, rate & tag
            page.keyboard.press("i")
            expect(page.get_by_test_id("viewer-info-panel")).to_be_visible()

            # Star rating & tag addition in Info panel
            page.get_by_test_id("info-star-4").click()
            page.get_by_test_id("info-tag-input").click()
            page.keyboard.type("Merapi")
            page.keyboard.press("Enter")
            expect(page.get_by_test_id("viewer-info-panel").get_by_text("Merapi")).to_be_visible()

            # Reset rotation to 0 for clean Viewer.dc.html screenshot
            page.keyboard.press("Shift+r")
            assert page.get_by_test_id("viewer-canvas").get_attribute("data-rotation") == "0"

            # Slideshow toggle button
            page.get_by_test_id("viewer-slideshow-btn").click()
            assert (
                page.get_by_test_id("viewer-slideshow-btn").get_attribute("data-playing") == "true"
            )
            page.get_by_test_id("viewer-slideshow-btn").click()

            assert_no_native_interactive(page)
            artifacts_dir = ROOT / "tests" / ".artifacts"
            artifacts_dir.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(artifacts_dir / "tahap5-viewer.png"))

            # Back to gallery via Escape / Back button
            page.get_by_test_id("viewer-back-btn").click()
            expect(page.get_by_test_id("gallery-view")).to_be_visible()

            assert not errors, f"Uncaught page errors: {errors}"
            browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    print("ALL TAHAP 5 PLAYWRIGHT CHECKS PASSED")


if __name__ == "__main__":
    try:
        run_tests()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
