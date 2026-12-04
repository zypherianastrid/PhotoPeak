"""Console, pageerror, CSP, and network error collector for Playwright pages."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import List
from playwright.sync_api import ConsoleMessage, Page, Request, Response


SUSPICIOUS_PATTERNS = (
    "not allowed",
    "denied",
    "content security policy",
    "unhandledrejection",
    "uncaught",
    "tauri",
)


@dataclass
class ConsoleCollector:
    console_errors: List[str] = field(default_factory=list)
    page_errors: List[str] = field(default_factory=list)
    csp_or_perm_errors: List[str] = field(default_factory=list)
    http_errors: List[str] = field(default_factory=list)
    request_failures: List[str] = field(default_factory=list)
    all_logs: List[str] = field(default_factory=list)

    def attach(self, page: Page) -> None:
        page.on("console", self._on_console)
        page.on("pageerror", self._on_page_error)
        page.on("requestfailed", self._on_request_failed)
        page.on("response", self._on_response)

    def _on_console(self, msg: ConsoleMessage) -> None:
        text = msg.text
        entry = f"[{msg.type}] {text}"
        self.all_logs.append(entry)
        low = text.lower()
        if msg.type == "error":
            self.console_errors.append(entry)
        if any(pat in low for pat in ("content security policy", "not allowed", "permission denied")):
            self.csp_or_perm_errors.append(entry)

    def _on_page_error(self, exc: Exception) -> None:
        entry = f"[pageerror] {exc}"
        self.page_errors.append(entry)
        self.all_logs.append(entry)

    def _on_request_failed(self, req: Request) -> None:
        failure = req.failure or "unknown"
        # Ignore aborted navigations/prefetches if harmless, but record all
        entry = f"[requestfailed] {req.method} {req.url} -> {failure}"
        self.request_failures.append(entry)

    def _on_response(self, resp: Response) -> None:
        if resp.status >= 400:
            self.http_errors.append(f"[http {resp.status}] {resp.url}")

    def has_fatal_errors(self) -> bool:
        return bool(self.console_errors or self.page_errors or self.csp_or_perm_errors)

    def summary(self) -> dict:
        return {
            "console_errors": self.console_errors,
            "page_errors": self.page_errors,
            "csp_or_perm_errors": self.csp_or_perm_errors,
            "http_errors": self.http_errors,
            "request_failures": self.request_failures,
        }
