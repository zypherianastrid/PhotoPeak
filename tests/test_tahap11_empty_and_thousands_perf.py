"""E2E Playwright verification for Empty States (Albums/Folders) & 3,500-photo Koleksi performance."""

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

            # 1. Verify Empty States in Folders & Albums ("Tidak ada folder" & "Tidak ada album" + icon above text)
            page.goto(BASE_URL, wait_until="networkidle")
            page.get_by_test_id("nav-item-folders").click()
            expect(page.get_by_test_id("folders-view")).to_be_visible()
            while page.get_by_label("Hapus folder dari pustaka").count() > 0:
                page.get_by_label("Hapus folder dari pustaka").first.click()
                page.wait_for_timeout(80)
            f_empty = page.get_by_test_id("folders-empty-state")
            expect(f_empty).to_be_visible()
            expect(f_empty).to_contain_text("Tidak ada folder")
            f_icon_box = f_empty.locator("svg").first.bounding_box()
            f_text_box = f_empty.get_by_text("Tidak ada folder").bounding_box()
            assert f_icon_box and f_text_box and f_icon_box["y"] < f_text_box["y"], (
                "Folders icon must be positioned above text"
            )

            page.get_by_test_id("nav-item-albums").click()
            expect(page.get_by_test_id("albums-view")).to_be_visible()
            while page.locator("[aria-label^='Hapus album ']").count() > 0:
                page.locator("[aria-label^='Hapus album ']").first.click()
                page.wait_for_timeout(80)
            a_empty = page.get_by_test_id("albums-empty-state")
            expect(a_empty).to_be_visible()
            expect(a_empty).to_contain_text("Tidak ada album")
            a_icon_box = a_empty.locator("svg").first.bounding_box()
            a_text_box = a_empty.get_by_text("Tidak ada album").bounding_box()
            assert a_icon_box and a_text_box and a_icon_box["y"] < a_text_box["y"], (
                "Albums icon must be positioned above text"
            )
            artifacts_dir = ROOT / "tests" / ".artifacts"
            artifacts_dir.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(artifacts_dir / "tahap11-empty-album.png"))

            # 2. Load 3,500 photos in Koleksi and measure render + scroll virtualization performance
            t_load0 = time.perf_counter()
            page.goto(f"{BASE_URL}/?mockCount=3500", wait_until="networkidle")
            expect(page.get_by_test_id("gallery-view")).to_have_attribute("data-total-count", "3500")
            expect(page.locator("[data-testid^='photo-tile-']").first).to_be_visible()
            load_ms = (time.perf_counter() - t_load0) * 1000.0

            mounted_tiles = page.locator("[data-testid^='photo-tile-']").count()
            assert mounted_tiles <= 90, (
                f"Expected strict DOM virtualization (<= 90 mounted tiles out of 3500), got {mounted_tiles}"
            )

            # Measure rapid scroll across 3,500 photos (top -> mid -> bottom -> top)
            scroll_times: list[float] = []
            for frac in [0.25, 0.55, 0.85, 0.1]:
                t_s0 = time.perf_counter()
                page.evaluate(
                    """(f) => {
                        const grid = document.querySelector('[data-testid="virtual-photo-grid"]');
                        if (grid) grid.scrollTop = Math.floor(grid.scrollHeight * f);
                    }""",
                    frac,
                )
                page.wait_for_timeout(40)
                scroll_times.append((time.perf_counter() - t_s0) * 1000.0)

            avg_scroll_ms = sum(scroll_times) / max(1, len(scroll_times))
            print(
                f"PLAYWRIGHT_3500_PHOTOS_PERF initial_load_ms={load_ms:.2f} mounted_dom_tiles={mounted_tiles} avg_scroll_step_ms={avg_scroll_ms:.2f}"
            )
            assert_no_native_interactive(page)
            assert not errors, f"Uncaught page errors: {errors}"
            browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    print("ALL TAHAP 11 PLAYWRIGHT CHECKS PASSED")


if __name__ == "__main__":
    try:
        run_tests()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
