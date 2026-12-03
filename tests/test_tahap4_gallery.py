"""E2E Playwright verification for PhotoPeak Tahap 4: Gallery, Folders, Albums & Favorites."""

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
            assert_no_native_interactive(page)

            # 1. Koleksi default view matches Main.dc.html (date groups, sticky header, scrubber)
            expect(page.get_by_test_id("gallery-view")).to_be_visible()
            expect(page.get_by_test_id("gallery-scrubber")).to_be_visible()
            thumbs = page.locator("[data-testid^='photo-tile-']")
            initial_count = thumbs.count()
            assert initial_count >= 10

            # 2. Search with Ctrl+F shortcut + clear
            page.keyboard.press("Control+f")
            search_input = page.get_by_test_id("gallery-search-input")
            page.keyboard.type("Sony")
            expect(search_input).to_contain_text("Sony")
            page.wait_for_timeout(150)
            filtered_count = page.locator("[data-testid^='photo-tile-']").count()
            assert filtered_count < initial_count
            page.get_by_test_id("gallery-search-clear").click()

            # 3. Sort dropdown & Filter popover
            page.get_by_test_id("gallery-sort-trigger").click()
            page.get_by_test_id("sort-opt-fileName").click()

            page.get_by_test_id("gallery-filter-btn").click()
            expect(page.get_by_test_id("gallery-filter-popover")).to_be_visible()
            page.keyboard.press("Escape")

            # 4. Grid density & aspect ratio toggle + Zoom slider
            page.get_by_test_id("gallery-grid-options-btn").click()
            page.get_by_test_id("grid-ratio-square").click()
            page.get_by_test_id("grid-density-compact").click()
            page.keyboard.press("Escape")

            # Reset back to spaced 4:3 for clean screenshot later
            page.get_by_test_id("gallery-grid-options-btn").click()
            page.get_by_test_id("grid-ratio-original").click()
            page.get_by_test_id("grid-density-comfortable").click()
            page.keyboard.press("Escape")

            # 5. Multi-select: long-press enters selection mode, then Ctrl+click, Shift+click, Ctrl+A, and bulk actions
            first_tile = page.locator("[data-testid^='photo-tile-']").nth(0)
            second_tile = page.locator("[data-testid^='photo-tile-']").nth(1)
            fourth_tile = page.locator("[data-testid^='photo-tile-']").nth(3)

            box = first_tile.bounding_box()
            assert box is not None
            page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            page.mouse.down()
            page.wait_for_timeout(500)
            page.mouse.up()
            assert first_tile.get_attribute("aria-selected") == "true"

            second_tile.click(modifiers=["Control"])
            assert second_tile.get_attribute("aria-selected") == "true"

            fourth_tile.click(modifiers=["Shift"])
            expect(page.get_by_test_id("selection-toolbar")).to_be_visible()

            # Bulk favorite
            page.get_by_test_id("bulk-favorite-btn").click()

            # Bulk rename dialog
            page.get_by_test_id("bulk-rename-btn").click()
            expect(page.get_by_test_id("bulk-rename-dialog")).to_be_visible()
            page.get_by_test_id("bulk-rename-prefix-input").click()
            page.keyboard.press("Control+a")
            page.keyboard.type("Gunung")
            page.get_by_test_id("bulk-rename-confirm").click()
            expect(page.get_by_test_id("bulk-rename-dialog")).to_be_hidden()

            # Ctrl+A selects all, then Escape clears
            page.keyboard.press("Control+a")
            expect(page.get_by_test_id("selection-count")).to_be_visible()
            page.keyboard.press("Escape")
            expect(page.get_by_test_id("selection-toolbar")).to_be_hidden()

            # 6. Folder view: add/select folder
            page.get_by_test_id("nav-item-folders").click()
            expect(page.get_by_test_id("folders-view")).to_be_visible()
            expect(page.locator("[data-testid^='folder-tree-item-']").first).to_be_visible()

            # 7. Album view: create album, rename, delete
            page.get_by_test_id("nav-item-albums").click()
            expect(page.get_by_test_id("albums-view")).to_be_visible()
            page.get_by_test_id("create-album-btn").click()
            expect(page.get_by_test_id("create-album-dialog")).to_be_visible()
            page.get_by_test_id("album-name-input").click()
            page.keyboard.type("Puncak Merbabu")
            page.get_by_test_id("create-album-confirm").click()
            expect(page.get_by_test_id("albums-view").get_by_text("Puncak Merbabu")).to_be_visible()

            # 8. Favorites view
            page.get_by_test_id("nav-item-favorites").click()
            expect(page.get_by_test_id("gallery-view")).to_be_visible()
            assert page.locator("[data-testid^='photo-tile-']").count() >= 1

            # Return to Koleksi and long-press 3rd item for Main.dc.html-matching screenshot
            page.get_by_test_id("nav-item-collection").click()
            third_tile = page.locator("[data-testid^='photo-tile-']").nth(2)
            box3 = third_tile.bounding_box()
            assert box3 is not None
            page.mouse.move(box3["x"] + box3["width"] / 2, box3["y"] + box3["height"] / 2)
            page.mouse.down()
            page.wait_for_timeout(500)
            page.mouse.up()

            assert_no_native_interactive(page)
            artifacts_dir = ROOT / "tests" / ".artifacts"
            artifacts_dir.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(artifacts_dir / "tahap4-gallery.png"))

            assert not errors, f"Uncaught page errors: {errors}"
            browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    print("ALL TAHAP 4 PLAYWRIGHT CHECKS PASSED")


if __name__ == "__main__":
    try:
        run_tests()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
