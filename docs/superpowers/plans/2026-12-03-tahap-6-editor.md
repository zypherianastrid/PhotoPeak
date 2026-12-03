# PhotoPeak Tahap 6 Implementation Plan — Photo Editor (Core Pipeline, Crop, Adjust & Filters)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build the non-destructive Photo Editor matching `PhotoPeak UI-project/Editor.dc.html`, featuring a parallelized Rust full-resolution imaging pipeline (`rayon`), 60fps real-time HTML5 Canvas preview engine, Crop & Rotate (aspect presets, lock, grid overlays, ±45° straighten), Adjust (Light, Color + HSL + Tone Curve, Detail), 18 Filter presets with live thumbnails & intensity slider, Auto Enhance, Auto White Balance, and Undo/Redo history stack.

**Architecture:**
- Backend (`src-tauri/src/imaging/`):
  - `params.rs`: Serializable `EditParams` aligned 1:1 with TypeScript `EditParams`.
  - `pipeline.rs`: Parallel `rayon` pixel pipeline (Light, Color, HSL, Tone Curve, Filter presets, Detail, Vignette, Grain, Crop/Straighten/Rotate/Flip) + `compute_auto_enhance` & `compute_auto_white_balance`.
  - `commands/imaging.rs`: Tauri async commands (`auto_enhance_photo`, `auto_white_balance_photo`, `save_edited_photo`).
- Frontend (`src/features/editor/` & `src/stores/editorStore.ts`):
  - `editTypes.ts` & `filterPresets.ts`: Shared `EditParams`, 18 filter preset definitions, default values.
  - `previewRenderer.ts`: High-speed 60fps `<canvas>` processor applying the exact same math on a screen-sized working buffer (<= 1600px edge) + Tone Curve LUT + HSL + Detail + Vignette + Crop/Straighten.
  - `editorStore.ts`: Zustand store with unlimited Undo/Redo history stack, Compare (Before/After) split position, active tab (`crop` | `adjust` | `filter` | `markup` | `retouch` | `resize`), dirty tracking.
  - `EditorView.tsx`, `CropPanel.tsx`, `AdjustPanel.tsx`, `ToneCurveEditor.tsx`, `FilterPanel.tsx`, `CropOverlay.tsx`.

## Global Constraints
- Exact visual fidelity to `PhotoPeak UI-project/Editor.dc.html`.
- Zero native HTML interactive elements.
- Zero `any` in TypeScript; zero `unwrap()` in Rust production code.
