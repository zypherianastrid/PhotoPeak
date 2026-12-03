# PhotoPeak Tahap 8 Implementation Plan — Settings, Shortcuts, i18n, Batch Edit & Compare

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Implement full Settings (`Umum`, `Tampilan`, `Pustaka`, `Pintasan`, `Tentang` matching `Settings.dc.html`), full ID/EN i18n, customizable keyboard shortcuts, side-by-side synchronized Compare view, and Batch Edit + parallel Rust export.

**Architecture:**
- Backend (`src-tauri/src/`): Add `batch_export_edited` command in `commands/imaging.rs` processing multiple photos in parallel via `rayon` with `apply_edit_pipeline` + `export_image_with_options` and emitting `photopeak://batch-progress`.
- i18n (`src/i18n/translations.ts`, `src/i18n/useTranslation.ts`): Strongly-typed `id` and `en` dictionaries wired into Sidebar, Gallery, Viewer, Editor, Settings, Compare, and Batch Edit.
- Settings & Shortcuts (`src/stores/settingsStore.ts`, `src/lib/shortcuts.ts`): Language, default viewer zoom, slideshow defaults, reduced motion sync, and customizable keyboard shortcut map with conflict-free reset.
- Views:
  - `src/features/settings/SettingsView.tsx`: Sub-tabs `Umum`, `Tampilan`, `Pustaka` (live cache size + clear cache + folder list), `Pintasan` (interactive key capture + reset), `Tentang` (PhotoPeakWordmark + version/arch).
  - `src/features/viewer/CompareView.tsx`: Dual-pane side-by-side viewer with synchronized zoom & pan, swap A/B, and photo switcher.
  - `src/features/gallery/BatchEditDialog.tsx`: Preset/adjustments + format/quality + parallel batch export triggered from `SelectionToolbar`.

## Global Constraints
- Visual fidelity to `PhotoPeak UI-project/Settings.dc.html` and `PhotoPeak Logo`.
- Zero native HTML interactive elements.
- Zero `any` in TypeScript; zero `unwrap()` in Rust production code.
