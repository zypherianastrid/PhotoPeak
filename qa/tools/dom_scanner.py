"""DOM & Accessibility scanner (native element ban, aria, duplicate ids, target size, axe-core)."""

from __future__ import annotations

from pathlib import Path
from typing import Any
from playwright.sync_api import Page

AXE_PATH = Path(__file__).resolve().parent / "axe.min.js"


def scan_dom(page: Page, screen_name: str = "screen") -> dict[str, Any]:
    result = page.evaluate(
        """() => {
            const forbidden = Array.from(
                document.querySelectorAll('button, input, select, textarea, option, dialog, details, progress')
            ).map(el => ({
                tag: el.tagName.toLowerCase(),
                id: el.id || null,
                cls: el.className || null,
                testId: el.getAttribute('data-testid')
            }));

            const ids = {};
            const duplicateIds = [];
            for (const el of document.querySelectorAll('[id]')) {
                const id = el.id;
                if (!id) continue;
                ids[id] = (ids[id] || 0) + 1;
                if (ids[id] === 2) duplicateIds.push(id);
            }

            const imgsWithoutAlt = Array.from(document.querySelectorAll('img')).filter(
                img => !img.hasAttribute('alt')
            ).map(img => img.src?.slice(0, 80));

            const interactiveSelector = '[role="button"], [role="tab"], [role="menuitem"], [role="checkbox"], [role="switch"], [role="slider"], [role="textbox"]';
            const missingAria = [];
            const smallTargets = [];
            for (const el of document.querySelectorAll(interactiveSelector)) {
                const style = window.getComputedStyle(el);
                if (style.display === 'none' || style.visibility === 'hidden') continue;
                const rect = el.getBoundingClientRect();
                if (rect.width === 0 && rect.height === 0) continue;

                const label = (
                    el.getAttribute('aria-label') ||
                    el.getAttribute('aria-labelledby') ||
                    el.textContent ||
                    ''
                ).trim();
                if (!label) {
                    missingAria.push({
                        role: el.getAttribute('role'),
                        testId: el.getAttribute('data-testid'),
                        cls: String(el.className || '').slice(0, 60)
                    });
                }
                if (rect.width < 28 || rect.height < 28) {
                    smallTargets.push({
                        role: el.getAttribute('role'),
                        testId: el.getAttribute('data-testid'),
                        label: label.slice(0, 30),
                        w: Math.round(rect.width),
                        h: Math.round(rect.height)
                    });
                }
            }

            return {
                forbidden,
                duplicateIds,
                imgsWithoutAlt,
                missingAria,
                smallTargets,
                overflowX: document.documentElement.scrollWidth > window.innerWidth,
                scrollWidth: document.documentElement.scrollWidth,
                innerWidth: window.innerWidth,
            };
        }"""
    )
    result["screen"] = screen_name
    return result


def run_axe(page: Page, screen_name: str = "screen") -> dict[str, Any]:
    if not AXE_PATH.exists():
        return {"screen": screen_name, "skipped": True, "reason": "axe.min.js not found"}
    axe_src = AXE_PATH.read_text(encoding="utf-8")
    page.evaluate(axe_src)
    res = page.evaluate(
        """async () => {
            if (!window.axe) return { error: 'axe not loaded' };
            const r = await window.axe.run(document, {
                resultTypes: ['violations']
            });
            return {
                violations: r.violations.map(v => ({
                    id: v.id,
                    impact: v.impact,
                    description: v.description,
                    nodes: v.nodes.slice(0, 5).map(n => ({
                        target: n.target,
                        failureSummary: n.failureSummary
                    }))
                }))
            };
        }"""
    )
    res["screen"] = screen_name
    serious = [
        v for v in res.get("violations", []) if v.get("impact") in ("serious", "critical")
    ]
    res["serious_or_critical_count"] = len(serious)
    return res
