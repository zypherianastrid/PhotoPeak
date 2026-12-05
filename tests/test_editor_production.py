"""Comprehensive E2E Playwright verification for PhotoPeak Editor Production-Ready fixes."""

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


def canvas_hash(page: Page) -> str:
    return page.evaluate(
        """() => {
          const c = document.querySelector('[data-testid="editor-preview-canvas"]');
          if (!c || c.width === 0 || c.height === 0) return "";
          const ctx = c.getContext('2d');
          const d = ctx.getImageData(0, 0, c.width, c.height).data;
          let h = 2166136261;
          for (let i = 0; i < d.length; i += 4) {
            h ^= d[i];
            h = Math.imul(h, 16777619);
            h ^= d[i + 1];
            h = Math.imul(h, 16777619);
            h ^= d[i + 2];
            h = Math.imul(h, 16777619);
          }
          return (h >>> 0).toString(16) + ':' + c.width + 'x' + c.height;
        }"""
    )


def drag_slider(page: Page, test_id: str, delta_x: float) -> None:
    thumb = page.get_by_test_id(test_id)
    thumb.scroll_into_view_if_needed()
    box = thumb.bounding_box()
    assert box is not None
    cx = box["x"] + box["width"] / 2
    cy = box["y"] + box["height"] / 2
    page.mouse.move(cx, cy)
    page.mouse.down()
    for step in range(1, 9):
        page.mouse.move(cx + (delta_x * step) / 8, cy)
        page.wait_for_timeout(15)
    page.mouse.up()
    page.wait_for_timeout(100)


def run_tests() -> None:
    proc = start_vite()
    try:
        wait_for_server(BASE_URL)
        with sync_playwright() as p:
            browser = p.chromium.launch()
            context = browser.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
            page = context.new_page()
            errors: list[str] = []
            page.on("pageerror", lambda err: errors.append(str(err)))

            page.goto(BASE_URL, wait_until="networkidle")

            # Open Viewer -> Editor
            page.locator("[data-testid^='photo-tile-']").first.dblclick()
            expect(page.get_by_test_id("viewer-view")).to_be_visible()
            page.get_by_test_id("viewer-edit-btn").click()
            expect(page.get_by_test_id("editor-view")).to_be_visible()
            page.wait_for_timeout(200)

            # 1. Overlay bounds MUST match rendered canvas bounds (not letterboxed stage)
            canvas_box = page.get_by_test_id("editor-preview-canvas").bounding_box()
            assert canvas_box is not None and canvas_box["width"] > 50

            page.get_by_test_id("editor-tab-crop").click()
            crop_box = page.get_by_test_id("crop-overlay").bounding_box()
            assert crop_box is not None
            assert abs(crop_box["x"] - canvas_box["x"]) <= 2.5, (
                f"crop-overlay x={crop_box['x']} misaligned with canvas x={canvas_box['x']}"
            )
            assert abs(crop_box["y"] - canvas_box["y"]) <= 2.5, (
                f"crop-overlay y={crop_box['y']} misaligned with canvas y={canvas_box['y']}"
            )
            assert abs(crop_box["width"] - canvas_box["width"]) <= 2.5, (
                f"crop-overlay w={crop_box['width']} misaligned with canvas w={canvas_box['width']}"
            )
            assert abs(crop_box["height"] - canvas_box["height"]) <= 2.5, (
                f"crop-overlay h={crop_box['height']} misaligned with canvas h={canvas_box['height']}"
            )

            # 2. Crop: Custom aspect ratio inputs & live Straighten preview
            page.get_by_test_id("crop-ratio-custom").click()
            expect(page.get_by_test_id("crop-custom-w")).to_be_visible()
            expect(page.get_by_test_id("crop-custom-h")).to_be_visible()

            before_straighten = canvas_hash(page)
            drag_slider(page, "crop-slider-straighten", 45)
            after_straighten = canvas_hash(page)
            assert before_straighten != after_straighten, "Straighten slider did not live-preview in Crop tab"

            # Verify no black corner bleed after straightening
            corner_lum = page.evaluate(
                """() => {
                  const c = document.querySelector('[data-testid="editor-preview-canvas"]');
                  const p = c.getContext('2d').getImageData(2, 2, 1, 1).data;
                  return p[0] + p[1] + p[2];
                }"""
            )
            assert corner_lum > 20, f"Straighten left dark/void corner (sum={corner_lum})"

            # Reset crop & apply 1:1 -> Resize must reflect cropped dimensions
            page.get_by_test_id("crop-reset-btn").click()
            page.get_by_test_id("crop-ratio-1:1").click()
            page.get_by_test_id("editor-tab-resize").click()
            summary = page.get_by_test_id("resize-output-summary").inner_text()
            assert "3024 × 3024" in summary, f"Expected cropped 3024 x 3024 in Resize summary, got: {summary}"

            # 3. Adjust: Clarity / Sharpen / NR visibly update preview + Undo coalescing
            page.get_by_test_id("editor-tab-adjust").click()
            drag_slider(page, "adj-slider-exposure", 40)
            assert page.get_by_test_id("adj-slider-exposure").get_attribute("aria-valuenow") != "0"
            page.get_by_test_id("editor-undo-btn").click()
            assert page.get_by_test_id("adj-slider-exposure").get_attribute("aria-valuenow") == "0", (
                "Dragging slider flooded Undo stack instead of committing 1 undo step"
            )

            page.get_by_test_id("adj-section-detail").click()
            before_clarity = canvas_hash(page)
            drag_slider(page, "adj-slider-clarity", 50)
            after_clarity = canvas_hash(page)
            assert before_clarity != after_clarity, "Clarity slider had no effect on canvas preview"

            before_sharpen = canvas_hash(page)
            drag_slider(page, "adj-slider-sharpen", 50)
            assert page.get_by_test_id("adj-slider-sharpen").get_attribute("aria-valuenow") != "0", (
                "Sharpen slider value did not change on drag"
            )
            after_sharpen = canvas_hash(page)
            assert before_sharpen != after_sharpen, "Sharpen slider had no effect on canvas preview"

            before_nr = canvas_hash(page)
            drag_slider(page, "adj-slider-nr", 50)
            assert page.get_by_test_id("adj-slider-nr").get_attribute("aria-valuenow") != "0", (
                "NR slider value did not change on drag"
            )
            after_nr = canvas_hash(page)
            assert before_nr != after_nr, "Noise reduction slider had no effect on canvas preview"

            # 4. Tone Curve: add + double-click remove point
            page.get_by_test_id("adj-section-color").click()
            curve = page.get_by_test_id("tone-curve-canvas")
            curve.scroll_into_view_if_needed()
            cbox = curve.bounding_box()
            assert cbox is not None
            before_curve = canvas_hash(page)
            page.mouse.click(cbox["x"] + cbox["width"] * 0.5, cbox["y"] + cbox["height"] * 0.25)
            page.wait_for_timeout(80)
            mid_curve = canvas_hash(page)
            assert before_curve != mid_curve, "Adding Tone Curve point did not update preview"
            page.mouse.dblclick(cbox["x"] + cbox["width"] * 0.5, cbox["y"] + cbox["height"] * 0.25)
            page.wait_for_timeout(80)
            after_remove_curve = canvas_hash(page)
            assert after_remove_curve == before_curve, "Double-clicking Tone Curve point did not remove it"

            # 5. Markup: click-to-place text, opacity slider, Delete key
            page.get_by_test_id("editor-tab-markup").click()
            markup_box = page.get_by_test_id("markup-overlay").bounding_box()
            assert markup_box is not None
            page.get_by_test_id("markup-tool-text").click()
            page.mouse.click(markup_box["x"] + markup_box["width"] * 0.25, markup_box["y"] + markup_box["height"] * 0.3)
            expect(page.locator("[data-testid^='markup-layer-item-']")).to_have_count(1)
            expect(page.get_by_test_id("markup-opacity-slider")).to_be_visible()
            page.keyboard.press("Delete")
            expect(page.locator("[data-testid^='markup-layer-item-']")).to_have_count(0)

            # 6. Retouch: brush cursor & clone source marker
            page.get_by_test_id("editor-tab-retouch").click()
            rt_overlay = page.get_by_test_id("retouch-overlay")
            rt_box = rt_overlay.bounding_box()
            assert rt_box is not None
            page.mouse.move(rt_box["x"] + rt_box["width"] * 0.5, rt_box["y"] + rt_box["height"] * 0.5)
            expect(page.get_by_test_id("retouch-brush-cursor")).to_be_visible()

            page.get_by_test_id("retouch-tool-clone").click()
            page.keyboard.down("Alt")
            page.mouse.click(rt_box["x"] + rt_box["width"] * 0.3, rt_box["y"] + rt_box["height"] * 0.4)
            page.keyboard.up("Alt")
            expect(page.get_by_test_id("retouch-clone-source-marker")).to_be_visible()

            # 7. Save As in browser mode triggers actual file download
            page.get_by_test_id("editor-save-as-btn").click()
            expect(page.get_by_test_id("save-as-dialog")).to_be_visible()
            with page.expect_download(timeout=5000) as dl_info:
                page.get_by_test_id("save-as-confirm-btn").click()
            download = dl_info.value
            assert download.suggested_filename.endswith(".jpg")

            # 8. Overwrite Save clears dirty + sidecar so Cancel closes cleanly without Unsaved Dialog
            page.get_by_test_id("editor-save-btn").click()
            page.get_by_test_id("editor-overwrite-confirm-btn").click()
            page.wait_for_timeout(120)
            page.get_by_test_id("editor-cancel-btn").click()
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

    print("ALL PRODUCTION EDITOR PLAYWRIGHT CHECKS PASSED")


if __name__ == "__main__":
    try:
        run_tests()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
