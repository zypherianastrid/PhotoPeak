"""Final E2E Playwright verification for PhotoPeak Tahap 9: persistence, responsive shell & full smoke audit."""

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
            page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
            page.on(
                "console",
                lambda msg: errors.append(f"console.{msg.type}: {msg.text}")
                if msg.type == "error"
                else None,
            )

            page.goto(BASE_URL, wait_until="networkidle")
            expect(page.get_by_test_id("app-shell")).to_be_visible()
            assert_no_native_interactive(page)

            # 1. Cross-view navigation smoke & zero-native audit (showcase tab removed)
            assert page.get_by_test_id("nav-item-showcase").count() == 0
            for nav_id in [
                "nav-item-folders",
                "nav-item-albums",
                "nav-item-favorites",
                "nav-item-settings",
            ]:
                page.get_by_test_id(nav_id).click()
                assert_no_native_interactive(page)

            # 2. Preference persistence across full reload (switch to Dark + Teal -> verify -> restore Light)
            page.get_by_test_id("theme-option-dark").click()
            page.get_by_test_id("accent-option-teal").click()
            page.get_by_test_id("settings-lang-trigger").click()
            page.get_by_test_id("settings-lang-en").click()
            expect(page.get_by_test_id("nav-item-collection")).to_contain_text("Collection")

            page.reload(wait_until="networkidle")
            expect(page.get_by_test_id("app-shell")).to_be_visible()
            root_el = page.locator("html")
            expect(root_el).to_have_attribute("data-theme", "dark")
            expect(root_el).to_have_attribute("data-accent", "teal")
            expect(page.get_by_test_id("nav-item-collection")).to_contain_text("Collection")

            # Restore defaults & verify persistence clear state
            page.get_by_test_id("nav-item-settings").click()
            page.get_by_test_id("theme-option-light").click()
            page.get_by_test_id("accent-option-blue").click()
            page.get_by_test_id("settings-lang-trigger").click()
            page.get_by_test_id("settings-lang-id").click()
            expect(page.get_by_test_id("nav-item-collection")).to_contain_text("Koleksi")

            # 3. Responsive narrow window collapses sidebar cleanly
            page.get_by_test_id("nav-item-collection").click()
            page.set_viewport_size({"width": 760, "height": 640})
            page.wait_for_timeout(320)
            sidebar_box = page.get_by_test_id("sidebar").bounding_box()
            assert sidebar_box is not None and sidebar_box["width"] <= 80, (
                f"Expected collapsed sidebar <=80px at 760px width, got {sidebar_box}"
            )
            assert_no_native_interactive(page)

            artifacts_dir = ROOT / "tests" / ".artifacts"
            artifacts_dir.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(artifacts_dir / "tahap9-responsive.png"))

            assert not errors, f"Console/Page errors occurred: {errors}"
            browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


if __name__ == "__main__":
    try:
        run_tests()
        print("ALL TAHAP 9 PLAYWRIGHT CHECKS PASSED")
    except Exception:
        traceback.print_exc()
        sys.exit(1)
