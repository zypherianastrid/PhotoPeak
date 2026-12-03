"""E2E Playwright verification for PhotoPeak Tahap 8: Settings, Shortcuts, i18n, Batch Edit & Compare."""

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

            # 1. Select 2 photos in Gallery (Ctrl+click enters multi-select) -> Compare side-by-side
            tiles = page.locator("[data-testid^='photo-tile-']")
            tiles.nth(0).click(modifiers=["Control"])
            tiles.nth(1).click(modifiers=["Control"])
            expect(page.get_by_test_id("bulk-compare-btn")).to_be_visible()
            page.get_by_test_id("bulk-compare-btn").click()
            expect(page.get_by_test_id("compare-view")).to_be_visible()
            expect(page.get_by_test_id("compare-pane-left")).to_be_visible()
            expect(page.get_by_test_id("compare-pane-right")).to_be_visible()
            page.get_by_test_id("compare-zoom-in").click()
            expect(page.get_by_test_id("compare-zoom-label")).to_contain_text("125%")
            page.get_by_test_id("compare-back-btn").click()
            expect(page.get_by_test_id("gallery-view")).to_be_visible()

            # 2. Batch edit from SelectionToolbar
            page.get_by_test_id("bulk-batch-edit-btn").click()
            expect(page.get_by_test_id("batch-edit-dialog")).to_be_visible()
            page.get_by_test_id("batch-preset-vivid").click()
            page.get_by_test_id("batch-export-confirm").click()
            expect(page.get_by_test_id("batch-edit-dialog")).to_be_hidden()

            # 3. Settings sections + i18n + Shortcuts + Cache + About
            page.get_by_test_id("nav-item-settings").click()
            expect(page.get_by_test_id("settings-view")).to_be_visible()

            # Check Pustaka section (folders + cache)
            page.get_by_test_id("settings-tab-library").click()
            expect(page.get_by_test_id("settings-cache-size")).to_be_visible()
            page.get_by_test_id("settings-clear-cache-btn").click()

            # Check Umum section
            page.get_by_test_id("settings-tab-general").click()
            expect(page.get_by_test_id("settings-default-zoom")).to_be_visible()

            # Check Pintasan (customize shortcut + reset)
            page.get_by_test_id("settings-tab-shortcuts").click()
            sc_btn = page.get_by_test_id("shortcut-key-openEditor")
            expect(sc_btn).to_be_visible()
            sc_btn.click()
            page.keyboard.press("k")
            expect(sc_btn).to_contain_text("K")
            page.get_by_test_id("shortcuts-reset-btn").click()
            expect(sc_btn).to_contain_text("E")

            # Check Tentang section
            page.get_by_test_id("settings-tab-about").click()
            expect(page.get_by_test_id("settings-about-version")).to_be_visible()

            # Switch to Tampilan & switch language Indonesian <-> English
            page.get_by_test_id("settings-tab-appearance").click()
            page.get_by_test_id("settings-lang-trigger").click()
            page.get_by_test_id("settings-lang-en").click()
            expect(page.get_by_test_id("nav-item-collection")).to_contain_text("Collection")

            # Switch back to Indonesian for clean Settings.dc.html screenshot
            page.get_by_test_id("settings-lang-trigger").click()
            page.get_by_test_id("settings-lang-id").click()
            expect(page.get_by_test_id("nav-item-collection")).to_contain_text("Koleksi")

            assert_no_native_interactive(page)
            artifacts_dir = ROOT / "tests" / ".artifacts"
            artifacts_dir.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(artifacts_dir / "tahap8-settings.png"))

            assert not errors, f"Uncaught page errors: {errors}"
            browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    print("ALL TAHAP 8 PLAYWRIGHT CHECKS PASSED")


if __name__ == "__main__":
    try:
        run_tests()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
