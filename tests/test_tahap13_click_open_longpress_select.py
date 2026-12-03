"""E2E Playwright verification for single-click Viewer open vs long-press Selection mode."""

from __future__ import annotations

import os
import subprocess
import sys
import time
import traceback
import urllib.request
from pathlib import Path

from playwright.sync_api import Locator, Page, expect, sync_playwright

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


def long_press_tile(page: Page, tile: Locator, hold_ms: int = 500) -> None:
    box = tile.bounding_box()
    assert box is not None, "Expected visible bounding box for tile"
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.mouse.down()
    page.wait_for_timeout(hold_ms)
    page.mouse.up()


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
            first_tile = page.locator("[data-testid^='photo-tile-']").nth(0)
            second_tile = page.locator("[data-testid^='photo-tile-']").nth(1)
            expect(first_tile).to_be_visible()

            # 1. Single click opens Viewer immediately (NOT Selection mode)
            first_tile.click()
            expect(page.get_by_test_id("viewer-view")).to_be_visible()
            expect(page.get_by_test_id("viewer-info-panel")).to_be_hidden()

            # Return to Gallery and confirm selection toolbar is hidden
            page.get_by_test_id("viewer-back-btn").click()
            expect(page.get_by_test_id("gallery-view")).to_be_visible()
            expect(page.get_by_test_id("selection-toolbar")).to_be_hidden()

            # 2. Long press enters Selection mode without opening Viewer
            long_press_tile(page, first_tile)
            expect(page.get_by_test_id("selection-toolbar")).to_be_visible()
            expect(first_tile).to_have_attribute("aria-selected", "true")
            expect(page.get_by_test_id("viewer-view")).to_be_hidden()

            # 3. While Selection mode is active, clicking another tile adds to selection
            second_tile.click()
            expect(second_tile).to_have_attribute("aria-selected", "true")
            expect(page.get_by_test_id("selection-count")).to_contain_text("2 dipilih")
            expect(page.get_by_test_id("viewer-view")).to_be_hidden()

            # 4. Escape clears selection mode so single click opens Viewer again
            page.keyboard.press("Escape")
            expect(page.get_by_test_id("selection-toolbar")).to_be_hidden()
            second_tile.click()
            expect(page.get_by_test_id("viewer-view")).to_be_visible()

            assert_no_native_interactive(page)
            assert not errors, f"Uncaught page errors: {errors}"
            browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    print("ALL TAHAP 13 PLAYWRIGHT CHECKS PASSED")


if __name__ == "__main__":
    try:
        run_tests()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
