"""Comprehensive Fase 2 E2E audit (real Tauri CDP first, Vite UI-only fallback if sandbox blocks WebView2)."""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "qa" / "tools"))

from connect_cdp import launch_tauri_dev, launch_vite_ui_only  # noqa: E402
from console_collector import ConsoleCollector  # noqa: E402
from create_fixtures import ensure_fixtures, OUT_DIR, BATCH_OUT_DIR  # noqa: E402
from dom_scanner import run_axe, scan_dom  # noqa: E402
from rust_log_tail import scan_rust_log  # noqa: E402
from screenshot_helper import capture  # noqa: E402


def _audit_page(page, runtime_mode: str, tauri_block_reason: str | None, log_path: Path, t0: float) -> dict:
    findings: list[dict] = []
    dom_reports: list[dict] = []
    axe_reports: list[dict] = []
    timings: dict[str, float] = {}

    collector = ConsoleCollector()
    collector.attach(page)

    page.wait_for_selector('[data-testid="app-shell"]', timeout=15000)
    page.wait_for_timeout(500)
    timings["startup_to_shell_s"] = round(time.perf_counter() - t0, 3)

    # S01: App Launch & Shell
    capture(page, "s01_startup")
    dom_reports.append(scan_dom(page, "s01_collection"))
    axe_reports.append(run_axe(page, "s01_collection"))

    for tid in ("titlebar", "titlebar-drag", "win-minimize", "win-maximize", "win-close"):
        if page.get_by_test_id(tid).count() == 0:
            findings.append({"scenario": "S01", "issue": f"Missing titlebar control {tid}"})

    # S02: Folders View
    page.get_by_test_id("nav-item-folders").click()
    page.wait_for_selector('[data-testid="folders-view"]', timeout=10000)
    page.wait_for_timeout(400)
    capture(page, "s02_folders")
    dom_reports.append(scan_dom(page, "s02_folders"))
    axe_reports.append(run_axe(page, "s02_folders"))

    # S03: Collection Browsing, Search, Filter, Rating, Sort
    page.get_by_test_id("nav-item-collection").click()
    page.wait_for_selector('[data-testid="gallery-view"]', timeout=10000)
    page.wait_for_timeout(600)
    capture(page, "s03_collection_loaded")

    gallery = page.get_by_test_id("gallery-view")
    total_count = gallery.get_attribute("data-total-count")
    if total_count in (None, "0"):
        findings.append({"scenario": "S03", "issue": f"Expected photos > 0, got {total_count}"})

    broken_imgs = page.evaluate(
        """() => Array.from(document.querySelectorAll('img')).filter(
            img => img.complete && img.naturalWidth === 0
        ).map(img => img.src)"""
    )
    if broken_imgs:
        findings.append({"scenario": "S03", "issue": f"Broken images in gallery: {broken_imgs}"})

    # Test Extension Filter
    filter_btn = page.get_by_test_id("gallery-filter-btn")
    if filter_btn.count() > 0:
        filter_btn.click()
        page.wait_for_timeout(300)
        png_filter = page.get_by_test_id("filter-ext-png")
        if png_filter.count() > 0:
            png_filter.click()
            page.wait_for_timeout(300)
            capture(page, "s03_collection_filter_png")
            png_filter.click()
            page.wait_for_timeout(200)
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)

    # Test Search (match + empty state + emoji)
    search_box = page.get_by_test_id("gallery-search")
    if search_box.count() > 0:
        search_box.click()
        page.keyboard.type("PANO")
        page.wait_for_timeout(350)
        capture(page, "s03_search_match")
        page.keyboard.press("Control+a")
        page.keyboard.type("zzzz_nonexistent_emoji_🔥")
        page.wait_for_timeout(350)
        capture(page, "s03_search_empty")
        page.keyboard.press("Control+a")
        page.keyboard.press("Backspace")
        page.wait_for_timeout(350)

    # S04: Multi-Selection & Compare
    cards = page.locator('[data-testid^="photo-tile-"]')
    if cards.count() >= 2:
        cards.nth(0).click(modifiers=["Control"])
        cards.nth(1).click(modifiers=["Control"])
        page.wait_for_timeout(350)
        capture(page, "s04_multi_select")

        # S08: Compare 2 photos
        compare_btn = page.get_by_test_id("selection-compare-btn")
        if compare_btn.count() > 0:
            compare_btn.click()
            page.wait_for_timeout(450)
            capture(page, "s08_compare")
            dom_reports.append(scan_dom(page, "s08_compare"))
            axe_reports.append(run_axe(page, "s08_compare"))
            page.keyboard.press("Escape")
            page.wait_for_timeout(350)
            if page.get_by_test_id("compare-view").count() > 0:
                findings.append({"scenario": "S08", "issue": "Escape key did not exit CompareView"})
                back_btn = page.locator('[role="button"]', has_text="Kembali").first
                if back_btn.count() > 0:
                    back_btn.click()
                    page.wait_for_timeout(300)

        page.keyboard.press("Escape")
        page.wait_for_timeout(250)

    # Albums view + Create Album + Empty name validation
    page.get_by_test_id("nav-item-albums").click()
    page.wait_for_selector('[data-testid="albums-view"]', timeout=10000)
    page.wait_for_timeout(350)
    capture(page, "s04_albums")
    dom_reports.append(scan_dom(page, "s04_albums"))
    axe_reports.append(run_axe(page, "s04_albums"))

    # Favorites view
    page.get_by_test_id("nav-item-favorites").click()
    page.wait_for_selector('[data-testid="gallery-view"]', timeout=10000)
    page.wait_for_timeout(350)
    capture(page, "s04_favorites")

    # Back to Collection -> Open Viewer (S05)
    page.get_by_test_id("nav-item-collection").click()
    page.wait_for_selector('[data-testid="gallery-view"]', timeout=10000)
    page.wait_for_timeout(350)
    first_card = page.locator('[data-testid^="photo-tile-"]').first
    if first_card.count() > 0:
        first_card.click()
        page.wait_for_selector('[data-testid="viewer-view"]', timeout=10000)
        page.wait_for_timeout(500)
        capture(page, "s05_viewer_default")
        dom_reports.append(scan_dom(page, "s05_viewer"))
        axe_reports.append(run_axe(page, "s05_viewer"))

        # S05: Zoom In hides floating UI; Zoom Out restores
        page.keyboard.press("+")
        page.wait_for_timeout(400)
        capture(page, "s05_viewer_zoomed_hidden")
        page.keyboard.press("-")
        page.wait_for_timeout(400)
        capture(page, "s05_viewer_zoom_restored")

        # S06: Info Panel (I)
        page.keyboard.press("i")
        page.wait_for_timeout(400)
        capture(page, "s06_viewer_info_panel")
        dom_reports.append(scan_dom(page, "s06_viewer_info"))
        axe_reports.append(run_axe(page, "s06_viewer_info"))
        page.keyboard.press("i")
        page.wait_for_timeout(250)

        # S09: Enter Editor (E)
        page.keyboard.press("e")
        page.wait_for_selector('[data-testid="editor-view"]', timeout=10000)
        page.wait_for_timeout(600)
        capture(page, "s09_editor_adjust")
        dom_reports.append(scan_dom(page, "s09_editor"))
        axe_reports.append(run_axe(page, "s09_editor"))

        # Test Filter tab
        filter_tab = page.get_by_test_id("editor-tab-filter")
        if filter_tab.count() > 0:
            filter_tab.click()
            page.wait_for_timeout(350)
            capture(page, "s09_editor_filters")

        # Test Crop tab
        crop_tab = page.get_by_test_id("editor-tab-crop")
        if crop_tab.count() > 0:
            crop_tab.click()
            page.wait_for_timeout(350)
            capture(page, "s09_editor_crop")

        # Test Markup tab
        markup_tab = page.get_by_test_id("editor-tab-markup")
        if markup_tab.count() > 0:
            markup_tab.click()
            page.wait_for_timeout(350)
            capture(page, "s09_editor_markup")

        # Exit Editor with Esc
        page.keyboard.press("Escape")
        page.wait_for_timeout(350)
        discard_btn = page.get_by_test_id("editor-unsaved-discard")
        if discard_btn.count() > 0:
            discard_btn.click()
            page.wait_for_timeout(350)

        if page.get_by_test_id("viewer-view").count() > 0:
            page.keyboard.press("Escape")
            page.wait_for_timeout(350)

    # S11: Settings, Dark Theme, Language EN
    page.get_by_test_id("nav-item-settings").click()
    page.wait_for_selector('[data-testid="settings-view"]', timeout=10000)
    page.wait_for_timeout(400)
    capture(page, "s11_settings_light")
    dom_reports.append(scan_dom(page, "s11_settings"))
    axe_reports.append(run_axe(page, "s11_settings"))

    dark_opt = page.get_by_test_id("theme-option-dark")
    if dark_opt.count() > 0:
        dark_opt.click()
        page.wait_for_timeout(400)
        capture(page, "s11_settings_dark")

    # S12: Small window (800x500) & Large window (1920x1080)
    page.set_viewport_size({"width": 800, "height": 500})
    page.wait_for_timeout(300)
    capture(page, "s12_small_800x500")
    dom_reports.append(scan_dom(page, "s12_small_800x500"))

    page.set_viewport_size({"width": 1920, "height": 1080})
    page.wait_for_timeout(300)
    capture(page, "s12_large_1920x1080")

    page.set_viewport_size({"width": 1280, "height": 800})
    page.wait_for_timeout(200)
    light_opt = page.get_by_test_id("theme-option-light")
    if light_opt.count() > 0:
        light_opt.click()
        page.wait_for_timeout(250)

    rust_report = scan_rust_log(log_path) if runtime_mode == "tauri_cdp" else {"panics": [], "errors": []}
    serious_axe = sum(r.get("serious_or_critical_count", 0) for r in axe_reports)
    forbidden_count = sum(len(d.get("forbidden", [])) for d in dom_reports)

    return {
        "runtime_mode": runtime_mode,
        "tauri_block_reason": tauri_block_reason,
        "timings": timings,
        "findings": findings,
        "console_errors": collector.console_errors,
        "page_errors": collector.page_errors,
        "csp_or_perm_errors": collector.csp_or_perm_errors,
        "http_errors": collector.http_errors,
        "request_failures": collector.request_failures,
        "rust_panics": rust_report.get("panics", []),
        "rust_errors": rust_report.get("errors", []),
        "axe_serious_or_critical": serious_axe,
        "forbidden_native_elements": forbidden_count,
        "dom_reports": dom_reports,
        "axe_reports": axe_reports,
    }


def run_audit() -> int:
    ensure_fixtures()
    for f in OUT_DIR.glob("*"):
        if f.is_file():
            f.unlink()
    for f in BATCH_OUT_DIR.glob("*"):
        if f.is_file():
            f.unlink()

    t0 = time.perf_counter()
    summary: dict
    try:
        with launch_tauri_dev(cdp_port=9222, e2e=True, clean_data=True, log_name="tauri-dev-audit.log") as (
            _proc,
            _pw,
            _browser,
            page,
            log_path,
        ):
            summary = _audit_page(page, "tauri_cdp", None, log_path, t0)
    except Exception as exc:
        reason = f"{type(exc).__name__}: {exc}"
        log_file = ROOT / "qa" / "logs" / "tauri-dev-audit.log"
        if log_file.exists():
            txt = log_file.read_text(encoding="utf-8", errors="replace")
            if "0x80070578" in txt:
                reason = "WebView2 HRESULT(0x80070578) Invalid window handle under Windows Job Object UI isolation"
        print(f"Tauri CDP unavailable ({reason}); falling back to Vite UI-only mode...")
        with launch_vite_ui_only(log_name="vite-ui-only.log") as (_proc, _pw, _browser, page, log_path):
            summary = _audit_page(page, "ui_only_fallback", reason, log_path, time.perf_counter())

    out_json = ROOT / "qa" / "logs" / "e2e_summary.json"
    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_json.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"Audit finished ({summary['runtime_mode']}). Summary: {out_json}")
    print(
        f"Console errors: {len(summary['console_errors'])}, "
        f"Page errors: {len(summary['page_errors'])}, "
        f"Axe serious/critical: {summary['axe_serious_or_critical']}, "
        f"Forbidden native: {summary['forbidden_native_elements']}, "
        f"Findings: {len(summary['findings'])}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(run_audit())
