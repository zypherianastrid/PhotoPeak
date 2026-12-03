# PhotoPeak Tahap 2 Implementation Plan — Custom UI Component Library & Showcase

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build the complete custom UI component library in `src/components/ui/` (zero native interactive HTML elements) with smooth 120–250ms transitions on every interaction, full ARIA & keyboard navigation, and an interactive Component Showcase page matching `PhotoPeak UI-project`.

**Architecture:**
- Every component uses only `div`, `span`, `svg`, `canvas`, and `img` (no `<button>`, `<input>`, `<select>`, `<textarea>`, `<option>`, `<dialog>`, `<details>`, `<progress>`).
- Shared keyboard & focus utilities in `src/components/ui/utils/keyboard.ts` and portal/overlay positioning in `src/components/ui/OverlayPortal.tsx`.
- Modular CSS Modules per component using CSS design tokens from `src/styles/tokens/`.
- Export barrel in `src/components/ui/index.ts`.
- Interactive showcase in `src/features/showcase/ComponentShowcase.tsx` wired into `AppShell` navigation (`Komponen UI` tab) so every component and state transition can be inspected and tested live.

## Global Constraints
- Zero native HTML interactive elements anywhere in DOM (`button, input, select, textarea, option, dialog, details, progress`).
- Zero `any` in TypeScript (`strict: true`, `exactOptionalPropertyTypes: true`, `noUncheckedIndexedAccess: true`).
- Smooth transitions (`--duration-instant`/`fast`/`normal`/`slow`, `--ease-standard`), respecting `prefers-reduced-motion` and `data-reduced-motion="true"`.

---

### Task 1: Failing E2E Test (TDD RED)
- Write `tests/test_tahap2_ui_library.py` verifying:
  - Zero native interactive elements across the entire Showcase page.
  - Interactive tests for: `Button`/`IconButton`/`ToggleButton`, `Switch`, `Checkbox` (including indeterminate), `RadioGroup`, `Slider` (single, range, keyboard arrows, double-click reset), `NumberField`, `TextField` (typing, undo Ctrl+Z, clear), `Select` (open, arrow nav, select), `Menu` & `ContextMenu`, `Tooltip` & `Popover`, `Dialog` (open, Escape close), `Toast` (trigger & dismiss), `Tabs` & `SegmentedControl`, `ScrollArea`, `Splitter` (keyboard resize), `TreeItem`, `ColorPicker` (swatch + hex), `Spinner`, `ProgressBar`, `Skeleton`, `Badge`, `Divider`.

### Task 2: Icon System, Utilities & Core Action/Selection Controls
- `src/components/ui/utils/keyboard.ts`, `src/components/ui/Icon.tsx` (consistent 1.5px stroke SVG icon system covering Gallery, Viewer, Editor, Settings, and UI actions).
- `Button`, `IconButton`, `ToggleButton`, `Switch`, `Checkbox`, `RadioGroup`, `Badge`, `Divider`, `Spinner`, `ProgressBar`, `Skeleton`.

### Task 3: Numeric, Text & Range Input Controls
- `Slider` (single & dual-thumb range, bipolar center-origin support matching `Editor.dc.html`, snap points, double-click reset, keyboard step).
- `NumberField` (custom stepper + keyboard/direct editing).
- `TextField` (custom input built over internal abstracted `contenteditable` with caret, selection, copy/paste, IME composition guard, undo/redo history).

### Task 4: Navigation, Overlays, Layout & ColorPicker
- `Select` (Dropdown), `Menu`, `ContextMenu`, `Tooltip`, `Popover`, `Dialog`, `Toast` (`toastStore.ts` + `ToastViewport`), `Tabs`, `SegmentedControl`, `ScrollArea`, `Splitter`, `TreeItem`, `ColorPicker` (2D HSV canvas + Hue slider + Hex TextField).

### Task 5: Component Showcase & Full Verification
- Build `src/features/showcase/ComponentShowcase.tsx` + `ComponentShowcase.module.css`, wire `showcase` nav item into `Sidebar.tsx` / `AppShell.tsx` / `themeStore.ts`.
- Run `check_syntax.py`, `npm run typecheck`, `npm run lint`, `npm run build`, and `python tests/test_tahap2_ui_library.py` + `tests/test_tahap1_tokens_and_shell.py`, plus visual screenshot check.
