#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "=== [1/7] Checking QA_REPORT.md ==="
if [ ! -s "qa/QA_REPORT.md" ]; then
  echo "FAIL: qa/QA_REPORT.md is missing or empty."
  exit 1
fi

python - <<'PY'
import re, sys
from pathlib import Path

report = Path("qa/QA_REPORT.md").read_text(encoding="utf-8")
for line in report.splitlines():
    if "| Fixed" in line or "| FIXED" in line:
        if "qa/screenshots/" not in line and "qa/logs/" not in line and "tests/" not in line:
            print(f"FAIL: Fixed item missing evidence path: {line}")
            sys.exit(1)
print("QA_REPORT.md check passed.")
PY

echo "=== [2/7] Checking screenshots directory ==="
if ! ls qa/screenshots/*.png >/dev/null 2>&1; then
  echo "FAIL: qa/screenshots/ has no .png screenshots."
  exit 1
fi

echo "=== [3/7] Checking E2E summary (console/CSP/rust/axe) ==="
if [ ! -s "qa/logs/e2e_summary.json" ]; then
  echo "FAIL: qa/logs/e2e_summary.json is missing."
  exit 1
fi

python - <<'PY'
import json, sys
from pathlib import Path

s = json.loads(Path("qa/logs/e2e_summary.json").read_text(encoding="utf-8"))
checks = [
    ("console_errors", len(s.get("console_errors", []))),
    ("page_errors", len(s.get("page_errors", []))),
    ("csp_or_perm_errors", len(s.get("csp_or_perm_errors", []))),
    ("rust_panics", len(s.get("rust_panics", []))),
    ("axe_serious_or_critical", s.get("axe_serious_or_critical", 0)),
    ("forbidden_native_elements", s.get("forbidden_native_elements", 0)),
]
failed = [(k, v) for k, v in checks if v != 0]
if failed:
    print("FAIL: E2E summary has non-zero errors:", failed)
    sys.exit(1)
print("E2E summary clean.")
PY

echo "=== [4/7] Running TypeScript typecheck ==="
npm run typecheck

echo "=== [5/7] Running ESLint ==="
npm run lint

echo "=== [6/7] Running Cargo Clippy (-D warnings) ==="
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings

echo "=== [7/7] Running Cargo Test ==="
cargo test --manifest-path src-tauri/Cargo.toml

echo "ALL QA GATES PASSED (exit 0)."
