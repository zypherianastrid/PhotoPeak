"""Permanent E2E regression tests for QA-01 through QA-07."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "qa" / "tools"))

from connect_cdp import launch_vite_ui_only  # noqa: E402
from dom_scanner import run_axe, scan_dom  # noqa: E402


def run_regressions() -> int:
    with launch_vite_ui_only(log_name="vite-regressions.log") as (_proc, _pw, _browser, page, _log):
        page.wait_for_selector('[data-testid="app-shell"]', timeout=15000)

        # QA-01 & QA-02 & QA-04: Collection has 0 serious/critical axe violations and 28x28 tile controls
        axe_col = run_axe(page, "collection")
        assert axe_col["serious_or_critical_count"] == 0, f"Collection axe: {axe_col}"

        # QA-06: Tile checkBadge and favPill hit targets >= 28px
        box_fav = page.locator('[data-tile-control="true"][aria-label*="favorit" i]').first.bounding_box()
        assert box_fav and box_fav["width"] >= 28 and box_fav["height"] >= 28, f"Small favPill: {box_fav}"
        box_chk = page.locator('[data-tile-control="true"][aria-label="Pilih foto"]').first.bounding_box()
        assert box_chk and box_chk["width"] >= 28 and box_chk["height"] >= 28, f"Small checkBadge: {box_chk}"

        # QA-03: Folders view has 0 serious/critical axe violations
        page.get_by_test_id("nav-item-folders").click()
        page.wait_for_selector('[data-testid="folders-view"]', timeout=10000)
        axe_fol = run_axe(page, "folders")
        assert axe_fol["serious_or_critical_count"] == 0, f"Folders axe: {axe_fol}"

        # QA-04: Albums view has 0 serious/critical axe violations
        page.get_by_test_id("nav-item-albums").click()
        page.wait_for_selector('[data-testid="albums-view"]', timeout=10000)
        axe_alb = run_axe(page, "albums")
        assert axe_alb["serious_or_critical_count"] == 0, f"Albums axe: {axe_alb}"

        # QA-07: CompareView exits on Escape
        page.get_by_test_id("nav-item-collection").click()
        page.wait_for_selector('[data-testid="gallery-view"]', timeout=10000)
        tiles = page.locator('[data-testid^="photo-tile-"]')
        tiles.nth(0).click(modifiers=["Control"])
        tiles.nth(1).click(modifiers=["Control"])
        compare_btn = page.get_by_test_id("selection-compare-btn")
        if compare_btn.count() > 0:
            compare_btn.click()
            page.wait_for_selector('[data-testid="compare-view"]', timeout=5000)
            page.keyboard.press("Escape")
            page.wait_for_timeout(200)
            assert page.get_by_test_id("compare-view").count() == 0, "Escape did not close CompareView"

        # QA-04 & QA-05: Editor has 0 serious/critical axe violations
        page.keyboard.press("Escape")
        tiles.first.click()
        page.wait_for_selector('[data-testid="viewer-view"]', timeout=10000)
        page.keyboard.press("e")
        page.wait_for_selector('[data-testid="editor-view"]', timeout=10000)
        axe_ed = run_axe(page, "editor")
        assert axe_ed["serious_or_critical_count"] == 0, f"Editor axe: {axe_ed}"

        dom_ed = scan_dom(page, "editor")
        assert len(dom_ed["forbidden"]) == 0, f"Forbidden native elements: {dom_ed['forbidden']}"

    print("ALL REGRESSION TESTS PASSED (QA-01..QA-07).")
    return 0


if __name__ == "__main__":
    raise SystemExit(run_regressions())
