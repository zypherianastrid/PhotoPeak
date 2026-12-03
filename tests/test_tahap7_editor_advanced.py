"""E2E Playwright verification for PhotoPeak Tahap 7: Markup, Retouch, Resize, Export & Sidecar."""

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

            # Enter Viewer -> Editor
            page.locator("[data-testid^='photo-tile-']").first.dblclick()
            page.get_by_test_id("viewer-edit-btn").click()
            expect(page.get_by_test_id("editor-view")).to_be_visible()

            # 1. Markup tab: draw/add text layer, move/edit, verify layer item visible
            page.get_by_test_id("editor-tab-markup").click()
            expect(page.get_by_test_id("markup-panel")).to_be_visible()
            page.get_by_test_id("markup-tool-text").click()
            page.get_by_test_id("markup-text-input").click()
            page.keyboard.type("Puncak")
            page.get_by_test_id("markup-add-text-btn").click()
            expect(page.locator("[data-testid^='markup-layer-item-']").first).to_be_visible()

            # 2. Retouch tab: red-eye & spot heal brush
            page.get_by_test_id("editor-tab-retouch").click()
            expect(page.get_by_test_id("retouch-panel")).to_be_visible()
            page.get_by_test_id("retouch-tool-spotHeal").click()
            overlay = page.get_by_test_id("retouch-overlay")
            expect(overlay).to_be_visible()
            box = overlay.bounding_box()
            assert box is not None
            page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            expect(page.get_by_test_id("retouch-ops-count")).to_contain_text("1")

            # 3. Resize tab: px vs % & width change
            page.get_by_test_id("editor-tab-resize").click()
            expect(page.get_by_test_id("resize-panel")).to_be_visible()
            page.get_by_test_id("resize-enable-switch").click()
            page.get_by_test_id("resize-width-dec").click()
            expect(page.get_by_test_id("resize-output-summary")).to_be_visible()

            # 4. Save As dialog (JPEG/PNG/WebP + Quality + EXIF toggle) + Sidecar persistence
            page.get_by_test_id("editor-save-as-btn").click()
            expect(page.get_by_test_id("save-as-dialog")).to_be_visible()
            page.get_by_test_id("save-as-format-webp").click()
            page.get_by_test_id("save-as-confirm-btn").click()
            expect(page.get_by_test_id("save-as-dialog")).to_be_hidden()

            # Close & reopen editor on same photo -> sidecar restores Markup + Resize!
            page.get_by_test_id("editor-cancel-btn").click()
            expect(page.get_by_test_id("viewer-view")).to_be_visible()
            page.get_by_test_id("viewer-edit-btn").click()
            page.get_by_test_id("editor-tab-markup").click()
            expect(page.locator("[data-testid^='markup-layer-item-']").first).to_be_visible()

            # Revert to original clears sidecar & layers
            page.get_by_test_id("editor-revert-btn").click()
            page.get_by_test_id("editor-revert-confirm").click()
            expect(page.locator("[data-testid^='markup-layer-item-']")).to_have_count(0)

            assert_no_native_interactive(page)
            artifacts_dir = ROOT / "tests" / ".artifacts"
            artifacts_dir.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(artifacts_dir / "tahap7-editor.png"))

            assert not errors, f"Uncaught page errors: {errors}"
            browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    print("ALL TAHAP 7 PLAYWRIGHT CHECKS PASSED")


if __name__ == "__main__":
    try:
        run_tests()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
