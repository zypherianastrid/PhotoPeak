# PhotoPeak Tahap 7 Implementation Plan — Advanced Editor (Markup, Retouch, Resize, Export & Sidecar)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Complete the Photo Editor with non-destructive Markup/Draw layers (pen, highlighter, eraser, shapes, editable text), Retouch (red-eye removal, spot heal/clone), Resize (px/%, aspect lock, Lanczos3/CatmullRom/Bilinear/Nearest), Hold-to-compare Before/After, Save As dialog (JPEG/PNG/WebP, quality, EXIF preserve/strip), Revert to original, and `.photopeak.json` sidecar persistence.

**Architecture:**
- Backend (`src-tauri/src/imaging/`):
  - Extend `params.rs` with `MarkupLayer` (strokes, line, arrow, rect, ellipse, text), `RetouchOp` (red-eye, spot-heal, clone), `ResizeParams` (`enabled`, `width`, `height`, `resample`), and `ExportOptions` (`format`, `quality`, `preserveExif`).
  - Extend `pipeline.rs` to rasterize retouch ops, vector/text markup layers, and high-speed `fast_image_resize` resampling at full resolution.
  - Add sidecar I/O (`<photo>.photopeak.json`) and `save_edited_export` / `load_edit_sidecar` / `save_edit_sidecar` / `delete_edit_sidecar` commands in `commands/imaging.rs`.
- Frontend (`src/features/editor/`):
  - `MarkupPanel.tsx` & `MarkupOverlay.tsx`: Tool selector, color/size/font controls, interactive canvas drawing + layer selection/dragging/editing/deletion.
  - `RetouchPanel.tsx` & `RetouchOverlay.tsx`: Red-eye & spot-heal/clone brush controls + interactive brush overlay.
  - `ResizePanel.tsx`: Pixel/percent `SegmentedControl`, locked `NumberField` width/height, resampling `Select`.
  - `SaveAsDialog.tsx`: Format (`JPEG`/`PNG`/`WebP`), quality `Slider`, EXIF `Switch`, and `Revert to original` confirmation.
  - Extend `previewRenderer.ts` to render retouch ops and markup layers live at 60fps.

## Global Constraints
- Zero native HTML interactive elements.
- Zero `any` in TypeScript; zero `unwrap()` in Rust production code.
