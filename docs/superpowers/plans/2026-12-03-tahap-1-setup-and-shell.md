# PhotoPeak Tahap 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Set up the PhotoPeak desktop application (Tauri 2 + Vite + React 18+ + TypeScript strict + Rust), modular folder structure, complete CSS design tokens (colors, typography, spacing, radii, shadows, motion/animation tokens), theme system (Dark/Light/System, Accent colors, Mica effect, Reduced Motion), exact PhotoPeak logo assets, and custom Windows 11-style frameless TitleBar + AppShell matching `PhotoPeak Logo` and `PhotoPeak UI-project`.

**Architecture:**
- Frontend: Vite + React + TypeScript (`strict: true`, no `any`), Zustand theme/app store, CSS Modules + CSS custom properties in `src/styles/tokens/`. Zero native interactive HTML elements (`<button>`, `<input>`, `<select>`, etc.); all interactive elements built on `div`/`span`/`svg` with ARIA roles, `tabIndex`, and keyboard handlers.
- Backend: Rust + Tauri 2 with `decorations: false`, `resizable: true`, `shadow: true`, single-instance, window-state, dialog, fs, opener, clipboard-manager, store plugins, and clean module layout (`commands/`, `imaging/`, `library/`, `metadata/`, `state.rs`, `error.rs`).

**Tech Stack:** Tauri 2, Rust, React, TypeScript (strict), Vite, Zustand, CSS Modules, Python + Playwright (E2E verification).

## Global Constraints
- No native HTML interactive elements (`<button>`, `<input>`, `<select>`, `<textarea>`, `<option>`, `<dialog>`, `<details>`, `<progress>`).
- Smooth CSS transitions (120-250ms, `cubic-bezier(0.2, 0, 0, 1)`) on every interaction, automatically disabled when `prefers-reduced-motion` or reduced-motion setting is active.
- Exact visual fidelity to `PhotoPeak Logo/` and `PhotoPeak UI-project/`.
- Zero `any` in TypeScript; zero `unwrap()` in Rust production paths; clean `cargo clippy` and `tsc --noEmit`.

---

### Task 1: Project Scaffolding & Folder Structure
- Initialize `package.json`, `tsconfig.json` (strict), `tsconfig.node.json`, `vite.config.ts`, `eslint.config.js`, `.prettierrc`, `index.html`.
- Initialize `src-tauri/` (`Cargo.toml`, `build.rs`, `tauri.conf.json`, `capabilities/default.json`, modular `src/` stubs: `main.rs`, `lib.rs`, `error.rs`, `state.rs`, `commands/mod.rs`, `imaging/mod.rs`, `library/mod.rs`, `metadata/mod.rs`).
- Copy exact SVGs from `PhotoPeak Logo/` to `src/assets/logo/` and generate Tauri app icons (`icon.ico`, `32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.png`) from `photopeak-icon.svg`.
- Verify `npm install` and `cargo check`.

### Task 2: Design Tokens, Animation Tokens, and Theme Store (TDD)
- Write Playwright/Python + Node/Vitest failing test for theme resolution (`dark`, `light`, `system`), accent presets (`#4C8DFF`, `#2DD4A8`, `#F2994A`, `#E5568C`, `#9B7BFF`), `micaEnabled`, `reducedMotion`, and CSS token variables.
- Create `src/styles/tokens/` (`colors.css`, `typography.css`, `spacing.css`, `motion.css`, `index.css`) and `src/styles/global.css`.
- Create `src/stores/themeStore.ts` (Zustand) and `src/hooks/useThemeSync.ts` (applies `data-theme`, `data-accent`, `data-mica`, `data-reduced-motion`, CSS variables on `document.documentElement`).

### Task 3: Custom Frameless TitleBar & App Shell (TDD)
- Write failing Playwright test verifying:
  - No native interactive elements (`button`, `input`, `select`, `textarea`, `dialog`, `details`, `progress`) exist in DOM.
  - Custom TitleBar renders at 40px height with PhotoPeak logo, title `PhotoPeak`, and custom minimize/maximize/close controls (`role="button"`, keyboard accessible with `Enter`/`Space`, focus-visible styling).
  - Double-click drag region toggles maximize state indicator; navigation sidebar matches `Main.dc.html` (`220px` width, `Koleksi`, `Folder`, `Album`, `Favorit`, `Pengaturan` items with `36px` height).
  - Theme switching (Dark/Light), accent color switching, Mica toggle, and reduced-motion toggle update `document.documentElement` attributes and computed CSS tokens smoothly.
- Implement `src/lib/ipc/window.ts` (safe Tauri window API wrapper with browser fallback), `src/components/layout/TitleBar.tsx` + `TitleBar.module.css`, `src/components/layout/Sidebar.tsx` + `Sidebar.module.css`, `src/components/layout/AppShell.tsx` + `AppShell.module.css`, and `src/App.tsx`.

### Task 4: Full Verification (Syntax, Typecheck, Clippy, Build, Playwright E2E)
- Run `check_syntax.py` on JSON/Python files.
- Run `npx tsc --noEmit`, `npm run lint`, `npm run build`.
- Run `cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test` in `src-tauri/`.
- Run Playwright + Playwright MCP verification against Vite dev server and inspect screenshot.
