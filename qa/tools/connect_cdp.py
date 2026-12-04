"""Launch real Tauri app (dev or release) with WebView2 CDP and connect Playwright."""

from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
import time
import urllib.request
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator, Tuple

from playwright.sync_api import Browser, Page, Playwright, sync_playwright

ROOT = Path(__file__).resolve().parent.parent.parent
LOGS_DIR = ROOT / "qa" / "logs"


def wait_for_cdp(port: int, timeout_s: float = 90.0, proc: subprocess.Popen[bytes] | None = None) -> None:
    url = f"http://127.0.0.1:{port}/json/version"
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        if proc is not None and proc.poll() is not None:
            raise RuntimeError(f"Tauri process exited prematurely with code {proc.returncode}")
        try:
            with urllib.request.urlopen(url, timeout=1.5) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.5)
    raise TimeoutError(f"WebView2 CDP did not respond on port {port} within {timeout_s}s")


def wait_for_tauri_internals(page: Page, timeout_s: float = 30.0) -> None:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            has_tauri = page.evaluate("() => typeof window.__TAURI_INTERNALS__ !== 'undefined'")
            if has_tauri:
                return
        except Exception:
            pass
        time.sleep(0.3)
    raise AssertionError("window.__TAURI_INTERNALS__ not found — not running inside real Tauri WebView2!")


@contextmanager
def launch_tauri_dev(
    cdp_port: int = 9222,
    e2e: bool = True,
    clean_data: bool = True,
    log_name: str = "tauri-dev.log",
) -> Iterator[Tuple[subprocess.Popen[bytes], Playwright, Browser, Page, Path]]:
    LOGS_DIR.mkdir(parents=True, exist_ok=True)
    log_path = LOGS_DIR / log_name
    data_dir = Path(tempfile.mkdtemp(prefix="photopeak-e2e-"))

    env = os.environ.copy()
    env["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = f"--remote-debugging-port={cdp_port}"
    if e2e:
        env["APP_E2E"] = "1"
        env["APP_E2E_DATA_DIR"] = str(data_dir)

    npm_cmd = "npm.cmd" if os.name == "nt" else "npm"
    log_file = open(log_path, "wb")
    proc = subprocess.Popen(
        [npm_cmd, "run", "tauri", "dev"],
        cwd=str(ROOT),
        env=env,
        stdout=log_file,
        stderr=subprocess.STDOUT,
    )
    try:
        wait_for_cdp(cdp_port, timeout_s=120.0, proc=proc)
        with sync_playwright() as p:
            browser = p.chromium.connect_over_cdp(f"http://127.0.0.1:{cdp_port}")
            # Wait for main page
            deadline = time.time() + 20.0
            page = None
            while time.time() < deadline:
                if browser.contexts and browser.contexts[0].pages:
                    page = browser.contexts[0].pages[0]
                    break
                time.sleep(0.25)
            if page is None:
                raise RuntimeError("No WebView2 page found in CDP context")
            page.wait_for_load_state("domcontentloaded")
            wait_for_tauri_internals(page)
            yield proc, p, browser, page, log_path
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
        # Ensure photopeak.exe & vite child processes are cleaned up on Windows
        if os.name == "nt":
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            subprocess.run(
                ["taskkill", "/F", "/IM", "photopeak.exe"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        log_file.close()
        if clean_data and data_dir.exists():
            shutil.rmtree(data_dir, ignore_errors=True)


@contextmanager
def launch_vite_ui_only(
    url: str = "http://127.0.0.1:1420",
    log_name: str = "vite-ui-only.log",
) -> Iterator[Tuple[subprocess.Popen[bytes], Playwright, Browser, Page, Path]]:
    LOGS_DIR.mkdir(parents=True, exist_ok=True)
    log_path = LOGS_DIR / log_name
    npm_cmd = "npm.cmd" if os.name == "nt" else "npm"
    log_file = open(log_path, "wb")
    proc = subprocess.Popen(
        [npm_cmd, "run", "dev"],
        cwd=str(ROOT),
        stdout=log_file,
        stderr=subprocess.STDOUT,
    )
    try:
        deadline = time.time() + 25.0
        while time.time() < deadline:
            try:
                with urllib.request.urlopen(url, timeout=1.5) as resp:
                    if resp.status == 200:
                        break
            except Exception:
                time.sleep(0.25)
        else:
            raise TimeoutError(f"Vite dev server did not respond at {url}")

        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 1280, "height": 800})
            page.goto(url, wait_until="networkidle")
            yield proc, p, browser, page, log_path
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
        if os.name == "nt":
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        log_file.close()
