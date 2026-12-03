"""E2E Playwright verification for PhotoPeak Tahap 2: Custom UI Component Library & Showcase."""

from __future__ import annotations

import os
import subprocess
import sys
import time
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

            page.goto(f"{BASE_URL}/?showcase=1", wait_until="networkidle")

            # Showcase tab is removed from user sidebar, reachable via ?showcase=1 for UI tests
            assert page.get_by_test_id("nav-item-showcase").count() == 0
            expect(page.get_by_test_id("showcase-page")).to_be_visible()
            assert_no_native_interactive(page)

            # 1. Button, IconButton, ToggleButton
            toggle_btn = page.get_by_test_id("sc-toggle-btn")
            assert toggle_btn.get_attribute("aria-pressed") == "false"
            toggle_btn.click()
            assert toggle_btn.get_attribute("aria-pressed") == "true"

            # 2. Switch & Checkbox (including indeterminate)
            sw = page.get_by_test_id("sc-switch")
            assert sw.get_attribute("aria-checked") == "false"
            sw.focus()
            page.keyboard.press("Space")
            assert sw.get_attribute("aria-checked") == "true"

            cb = page.get_by_test_id("sc-checkbox-indeterminate")
            assert cb.get_attribute("aria-checked") == "mixed"
            cb.click()
            assert cb.get_attribute("aria-checked") == "true"

            # 3. RadioGroup keyboard arrow navigation
            r1 = page.get_by_test_id("sc-radio-a")
            r1.focus()
            page.keyboard.press("ArrowRight")
            assert page.get_by_test_id("sc-radio-b").get_attribute("aria-checked") == "true"

            # 4. Slider (keyboard increment + double-click reset) & RangeSlider
            slider = page.get_by_test_id("sc-slider-exposure")
            initial_val = slider.get_attribute("aria-valuenow")
            slider.focus()
            page.keyboard.press("ArrowRight")
            assert slider.get_attribute("aria-valuenow") != initial_val
            slider.dblclick()
            assert slider.get_attribute("aria-valuenow") == "0"

            range_low = page.get_by_test_id("sc-range-slider-min")
            range_high = page.get_by_test_id("sc-range-slider-max")
            expect(range_low).to_be_visible()
            expect(range_high).to_be_visible()

            # 5. NumberField stepper
            num_val = page.get_by_test_id("sc-number-value")
            before_num = num_val.inner_text()
            page.get_by_test_id("sc-number-inc").click()
            assert num_val.inner_text() != before_num

            # 6. TextField typing, Ctrl+Z undo, and clear
            tf_input = page.get_by_test_id("sc-textfield-input")
            tf_input.click()
            page.keyboard.type("Gunung")
            assert "Gunung" in tf_input.inner_text()
            page.keyboard.press("Control+z")
            # Clear button
            page.keyboard.type("Bromo")
            page.get_by_test_id("sc-textfield-clear").click()
            assert tf_input.inner_text().strip() == ""

            # 7. Select / Dropdown
            sel = page.get_by_test_id("sc-select-trigger")
            sel.click()
            opt = page.get_by_test_id("sc-select-option-name")
            expect(opt).to_be_visible()
            opt.click()
            expect(sel).to_contain_text("Nama file")

            # 8. Menu & ContextMenu
            page.get_by_test_id("sc-menu-trigger").click()
            menu_item = page.get_by_test_id("sc-menu-item-copy")
            expect(menu_item).to_be_visible()
            menu_item.click()

            ctx_area = page.get_by_test_id("sc-context-area")
            ctx_area.click(button="right")
            expect(page.get_by_test_id("sc-context-menu")).to_be_visible()
            page.keyboard.press("Escape")
            expect(page.get_by_test_id("sc-context-menu")).to_be_hidden()

            # 9. Tooltip & Popover
            page.get_by_test_id("sc-tooltip-target").hover()
            expect(page.get_by_role("tooltip")).to_be_visible()

            page.get_by_test_id("sc-popover-trigger").click()
            expect(page.get_by_test_id("sc-popover-content")).to_be_visible()
            page.keyboard.press("Escape")
            expect(page.get_by_test_id("sc-popover-content")).to_be_hidden()

            # 10. Dialog / Modal (open + Escape close)
            page.get_by_test_id("sc-open-dialog").click()
            dlg = page.get_by_role("dialog")
            expect(dlg).to_be_visible()
            assert_no_native_interactive(page)
            page.keyboard.press("Escape")
            expect(dlg).to_be_hidden()

            # 11. Toast
            page.get_by_test_id("sc-trigger-toast").click()
            toast = page.get_by_test_id("toast-item").first
            expect(toast).to_be_visible()

            # 12. Tabs & SegmentedControl
            tab2 = page.get_by_test_id("sc-tab-color")
            tab2.click()
            assert tab2.get_attribute("aria-selected") == "true"
            expect(page.get_by_test_id("sc-tabpanel-color")).to_be_visible()

            seg2 = page.get_by_test_id("sc-seg-grid")
            seg2.click()
            assert seg2.get_attribute("aria-checked") == "true"

            # 13. Splitter keyboard resize
            splitter_handle = page.get_by_test_id("sc-splitter-handle")
            before_pos = splitter_handle.get_attribute("aria-valuenow")
            splitter_handle.focus()
            page.keyboard.press("ArrowRight")
            assert splitter_handle.get_attribute("aria-valuenow") != before_pos

            # 14. TreeItem expand/collapse
            tree_node = page.get_by_test_id("sc-tree-pictures")
            assert tree_node.get_attribute("aria-expanded") == "false"
            tree_node.click()
            assert tree_node.get_attribute("aria-expanded") == "true"

            # 15. ColorPicker swatch selection & hex preview
            cp_swatch = page.get_by_test_id("sc-colorpicker-swatch-teal")
            cp_swatch.click()
            expect(page.get_by_test_id("sc-colorpicker-hex")).to_contain_text("#2DD4A8")

            # 16. ProgressBar, Spinner, Skeleton, Badge, Divider
            expect(page.get_by_role("progressbar")).to_be_visible()
            expect(page.get_by_test_id("sc-spinner")).to_be_visible()
            expect(page.get_by_test_id("sc-skeleton")).to_be_visible()
            expect(page.get_by_test_id("sc-badge")).to_be_visible()
            expect(page.get_by_test_id("sc-divider")).to_be_visible()

            assert_no_native_interactive(page)

            artifacts_dir = ROOT / "tests" / ".artifacts"
            artifacts_dir.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(artifacts_dir / "tahap2-showcase.png"))

            assert not errors, f"Uncaught page errors: {errors}"
            browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    print("ALL TAHAP 2 PLAYWRIGHT CHECKS PASSED")


if __name__ == "__main__":
    import traceback
    try:
        run_tests()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
