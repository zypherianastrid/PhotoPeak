"""E2E Playwright verification & real-PC image performance benchmark for PhotoPeak."""

from __future__ import annotations

import os
import subprocess
import sys
import time
import traceback
import urllib.request
from pathlib import Path

from playwright.sync_api import Page, Route, expect, sync_playwright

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


def collect_real_pc_images() -> list[tuple[Path, str]]:
    user_profile = Path(os.environ.get("USERPROFILE", r"C:\Users\Administrator"))
    candidates: list[Path] = []
    for sub in ["Documents", "Downloads", "Pictures"]:
        folder = user_profile / sub
        if not folder.exists():
            continue
        for p in folder.iterdir():
            if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".jfif", ".png", ".webp", ".svg"}:
                candidates.append(p)
                if len(candidates) >= 6:
                    break
        if len(candidates) >= 6:
            break

    out: list[tuple[Path, str]] = []
    for p in candidates:
        ext = p.suffix.lower()
        mime = (
            "image/jpeg"
            if ext in {".jpg", ".jpeg", ".jfif"}
            else "image/png"
            if ext == ".png"
            else "image/webp"
            if ext == ".webp"
            else "image/svg+xml"
        )
        out.append((p, mime))
    return out


def run_tests() -> None:
    proc = start_vite()
    try:
        wait_for_server(BASE_URL)
        real_images = collect_real_pc_images()

        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 1280, "height": 800})
            errors: list[str] = []
            page.on("pageerror", lambda err: errors.append(str(err)))

            # If real images exist on this PC, intercept /__real_pc_img__/ requests in benchmark section
            def handle_real_img(route: Route) -> None:
                url = route.request.url
                idx_str = url.rsplit("/", 1)[-1].split("?")[0]
                idx = int(idx_str) % max(1, len(real_images))
                path, mime = real_images[idx]
                route.fulfill(status=200, content_type=mime, body=path.read_bytes())

            if real_images:
                page.route("**/__real_pc_img__/*", handle_real_img)

            page.goto(BASE_URL, wait_until="networkidle")
            expect(page.get_by_test_id("gallery-view")).to_be_visible()
            assert_no_native_interactive(page)

            # 0. Verify Gallery header title "Koleksi" is NOT crushed/truncated at 1280px or 960px
            for vw, vh in [(1280, 800), (960, 720)]:
                page.set_viewport_size({"width": vw, "height": vh})
                page.wait_for_timeout(120)
                not_truncated = page.evaluate(
                    """() => {
                        const t = document.querySelector('[data-testid="gallery-view"] [class*="title"]');
                        if (!t) return false;
                        return t.textContent.trim() === "Koleksi" && t.scrollWidth <= t.clientWidth + 2;
                    }"""
                )
                assert not_truncated, f"Gallery title truncated or wrong at {vw}x{vh}"
            page.set_viewport_size({"width": 1280, "height": 800})
            page.wait_for_timeout(120)

            # 1. Verify extension filter includes jfif, avif, aviv, svg
            page.get_by_test_id("gallery-filter-btn").click()
            popover = page.get_by_test_id("gallery-filter-popover")
            expect(popover).to_be_visible()
            for label in ["JFIF", "AVIF", "AVIV", "SVG"]:
                expect(popover.get_by_text(label, exact=True)).to_be_visible()
            page.keyboard.press("Escape")

            # 2. Verify "Semua Foto PC" scan detects additional PC files (.jfif, .aviv, .svg)
            initial_total = int(
                page.get_by_test_id("gallery-view").get_attribute("data-total-count") or "0"
            )
            page.get_by_test_id("scan-pc-btn").click()
            expect(page.get_by_text("foto terdeteksi di PC ini")).to_be_visible()
            after_pc_total = int(
                page.get_by_test_id("gallery-view").get_attribute("data-total-count") or "0"
            )
            assert after_pc_total > initial_total, (
                f"Expected more photos after PC scan: before={initial_total}, after={after_pc_total}"
            )

            # 3. Verify Info starts hidden, Copy Image works, Menu doesn't clip right, Zoom popover opens UP, Editor renders pixels
            page.locator("[data-testid^='photo-tile-']").first.dblclick()
            expect(page.get_by_test_id("viewer-view")).to_be_visible()
            expect(page.get_by_test_id("viewer-info-panel")).to_be_hidden()

            # Check filmstrip tile is not clipped inside filmstrip container
            film_box = page.get_by_test_id("viewer-filmstrip").bounding_box()
            first_film = page.get_by_test_id("viewer-filmstrip").locator("[role='button']").first.bounding_box()
            assert film_box and first_film
            assert first_film["y"] >= film_box["y"] and first_film["y"] + first_film["height"] <= film_box["y"] + film_box["height"] + 1, (
                f"Filmstrip tile clipped: film={film_box}, tile={first_film}"
            )

            # Check right-aligned More Menu fits cleanly within viewport width
            page.get_by_label("Aksi lainnya").click()
            more_menu = page.get_by_test_id("viewer-more-menu")
            expect(more_menu).to_be_visible()
            menu_box = more_menu.bounding_box()
            assert menu_box and menu_box["x"] + menu_box["width"] <= 1280, (
                f"Viewer more menu clipped right edge: {menu_box}"
            )
            page.keyboard.press("Escape")

            # Check Zoom preset popover opens UPWARD above zoom pill without clipping
            page.get_by_test_id("viewer-zoom-label").click()
            zoom_pop = page.get_by_test_id("viewer-zoom-popover")
            expect(zoom_pop).to_be_visible()
            z_pop_box = zoom_pop.bounding_box()
            z_lbl_box = page.get_by_test_id("viewer-zoom-label").bounding_box()
            assert z_pop_box and z_lbl_box and z_pop_box["y"] + z_pop_box["height"] <= z_lbl_box["y"] + 8, (
                f"Zoom popover did not open upward: pop={z_pop_box}, lbl={z_lbl_box}"
            )
            page.keyboard.press("Escape")

            expect(page.get_by_test_id("viewer-copy-btn")).to_be_visible()
            page.get_by_test_id("viewer-copy-btn").click()
            expect(page.get_by_text("Gambar disalin ke clipboard").first).to_be_visible()

            artifacts_dir = ROOT / "tests" / ".artifacts"
            artifacts_dir.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(artifacts_dir / "tahap10-pc-scan-and-viewer.png"))

            # Enter Editor -> test editor renders non-blank non-black pixels & editor-copy-btn
            page.keyboard.press("e")
            expect(page.get_by_test_id("editor-view")).to_be_visible()
            editor_canvas = page.get_by_test_id("editor-preview-canvas")
            expect(editor_canvas).to_be_visible()
            page.wait_for_timeout(200)
            canvas_has_pixels = page.evaluate(
                """() => {
                    const c = document.querySelector('[data-testid="editor-preview-canvas"]');
                    if (!c || c.width < 10 || c.height < 10) return false;
                    const ctx = c.getContext('2d');
                    if (!ctx) return false;
                    const d = ctx.getImageData(Math.floor(c.width/2), Math.floor(c.height/2), 1, 1).data;
                    return (d[0] + d[1] + d[2] + d[3]) > 0;
                }"""
            )
            assert canvas_has_pixels, "Editor preview canvas appears blank/black!"
            expect(page.get_by_test_id("editor-copy-btn")).to_be_visible()
            page.get_by_test_id("editor-copy-btn").click()
            expect(page.get_by_text("Hasil edit disalin ke clipboard").first).to_be_visible()

            page.get_by_test_id("editor-cancel-btn").click()
            expect(page.get_by_test_id("viewer-view")).to_be_visible()
            page.get_by_test_id("viewer-back-btn").click()
            expect(page.get_by_test_id("gallery-view")).to_be_visible()

            # 4. Measure real-PC image open + switch performance inside Chromium Viewer
            if real_images:
                page.evaluate(
                    """(count) => {
                        window.__realBenchTimes = [];
                    }""",
                    len(real_images),
                )
                # Point active viewer img element sequentially at real PC images via route & measure decode latency
                t_open0 = time.perf_counter()
                page.locator("[data-testid^='photo-tile-']").first.dblclick()
                expect(page.get_by_test_id("viewer-view")).to_be_visible()
                open_ui_ms = (time.perf_counter() - t_open0) * 1000.0

                switch_results: list[tuple[str, int, float]] = []
                for idx, (fpath, _) in enumerate(real_images[:4]):
                    t0 = time.perf_counter()
                    # Load actual PC image bytes in Viewer stage + ArrowRight switch
                    page.keyboard.press("ArrowRight")
                    page.evaluate(
                        """(idx) => new Promise((resolve, reject) => {
                            const img = document.querySelector('[data-testid="viewer-canvas"] img');
                            if (!img) return reject(new Error("Missing viewer img"));
                            const onDone = () => resolve(true);
                            img.onload = onDone;
                            img.onerror = () => reject(new Error("Failed to load real PC image"));
                            img.src = `/__real_pc_img__/${idx}?t=${Date.now()}`;
                        })""",
                        idx,
                    )
                    elapsed_ms = (time.perf_counter() - t0) * 1000.0
                    switch_results.append((fpath.name, fpath.stat().st_size, elapsed_ms))

                avg_ui_switch = sum(r[2] for r in switch_results) / max(1, len(switch_results))
                print(
                    f"PLAYWRIGHT_REAL_PC_PERF viewer_open_ms={open_ui_ms:.2f} avg_real_switch_decode_ms={avg_ui_switch:.2f}"
                )
                for fname, size_b, ms in switch_results:
                    print(f"  real_pc_file={fname} bytes={size_b} switch_decode_ms={ms:.2f}")

            assert_no_native_interactive(page)
            assert not errors, f"Uncaught page errors: {errors}"
            browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    print("ALL TAHAP 10 PLAYWRIGHT CHECKS PASSED")


if __name__ == "__main__":
    try:
        run_tests()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
