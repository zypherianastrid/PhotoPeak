# Tahap 9 — Polish, Persistence, Final Audit & Windows Packaging Plan

> **For agent:** Execute step-by-step with Superpowers discipline (`test-driven-development`, `verification-before-completion`). Keep ZERO native interactive HTML elements and run `check_syntax.py` before Python/Playwright tests.

**Goal:** Polish user preference persistence (`themeStore`, `settingsStore`), native fullscreen window integration & Tauri capability, code formatting, Windows NSIS/MSI bundle + file-association metadata in `tauri.conf.json`, full E2E verification, and production release build (`photopeak.exe` + Windows installer).

---

### Task 1: Preference Persistence & Native Window Fullscreen Polish
- Create `src/lib/storage/prefsStorage.ts` with safe JSON read/write over `localStorage` (works in browser & WebView2 without blocking initial render).
- Persist `themeStore` (`themeMode`, `accent`, `micaEnabled`, `reducedMotion`) and `settingsStore` (`language`, `defaultViewerZoom`, `defaultSlideshowSec`, `shortcuts`) safely on change and hydrate on boot.
- Add `setWindowFullscreen(fullscreen: boolean)` to `src/lib/ipc/window.ts`, wire `ViewerView.tsx` `fullscreen` state to call `setWindowFullscreen`, and add `"core:window:allow-set-fullscreen"` to `src-tauri/capabilities/default.json`.
- Run `npm run format` (`prettier --write "src/**/*.{ts,tsx,css}"`) so `npm run format:check` passes cleanly across all 100% of frontend files.

### Task 2: Windows Packaging & File Associations (`src-tauri/tauri.conf.json`)
- Add Windows bundle metadata (`category`, `shortDescription`, `longDescription`, `publisher`, `fileAssociations` for JPEG/PNG/WebP/GIF/BMP/TIFF/ICO/SVG, and `windows.nsis` installer configuration) to `src-tauri/tauri.conf.json`.
- Update `SettingsView.tsx` About section / status badge with clean version & build metadata if needed, and ensure `ComponentShowcase` and responsive CSS stay intact.

### Task 3: Tahap 9 Final Verification Suite & Full Regression
- Write `tests/test_tahap9_polish_and_smoke.py`:
  - Checks zero forbidden native interactive elements across all views (`Collection`, `Folders`, `Albums`, `Favorites`, `Settings`, `Viewer`, `Compare`, `Editor`, `ComponentShowcase`).
  - Tests preference persistence across page reload (`themeMode`, `accent`, `language`, `shortcuts`).
  - Tests responsive narrow window (`760x640`) verifying sidebar collapse (`width < 100`) and usable controls.
  - Captures `tests/.artifacts/tahap9-responsive.png` and inspects visually.
- Run `check_syntax.py`, `npm run format:check`, `npm run typecheck`, `npm run lint`, `npm run build`.
- Run `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test` in `src-tauri/`.
- Run ALL Playwright suites (`test_tahap9` + `test_tahap8`..`test_tahap1`).

### Task 4: Windows Production Build & Installer (`npx tauri build`)
- Run `npx tauri build --bundles nsis` (and test `msi` or both if WiX toolset is available) to generate `photopeak.exe` and Windows setup installer in `src-tauri/target/release/bundle/`.
- Document exact bundle paths and verification results concisely for the user.
