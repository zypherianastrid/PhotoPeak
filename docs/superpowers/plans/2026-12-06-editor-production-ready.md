# PhotoPeak Editor Production-Ready Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix all placeholder, broken, and half-finished functionality across PhotoPeak's Edit menu (`EditorView`, 6 tabs, preview canvas, Rust export pipeline, EXIF/sidecar handling, and browser parity) so every edit tool is production-ready.

**Architecture:** Synchronize the frontend 60fps HTML5 Canvas preview (`previewRenderer.ts` + overlays + Zustand `editorStore.ts`) with the Rust full-resolution `rayon` pipeline (`src-tauri/src/imaging/pipeline.rs` + `commands/imaging.rs`). Fix coordinate mapping at the stage wrapper, eliminate undo flooding, implement missing algorithms (Clarity/Sharpen/NR preview, Spot Heal ring sampling, Rust text rasterizer, EXIF preservation, straighten auto-zoom), and wire full browser/Tauri export & sidecar lifecycle.

**Tech Stack:** React 19, TypeScript, Zustand, CSS Modules, Rust (`image`, `fast_image_resize`, `rayon`, `kamadak-exif`), Python + Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-editor-production-ready-design.md`

## Global Constraints
- Zero native HTML interactive elements (`button`, `input`, `select`, `textarea`, `option`, `dialog`, `details`, `progress`) — use `src/components/ui` primitives.
- Zero `any` in TypeScript; `npm run typecheck` and `npm run lint` must pass with 0 errors.
- Zero `unwrap()` in Rust production code; `cargo test` and `cargo clippy -- -D warnings` must pass.
- Preserve existing `data-testid` contracts in `tests/test_tahap6_editor.py` and `tests/test_tahap7_editor_advanced.py`.

## Review Focus
- Non-square / portrait / letterboxed photos: Crop, Markup, Retouch, and Compare Split coordinates must map strictly to the rendered image canvas, never the empty letterbox stage.
- Dragging any slider, tone curve point, crop handle, or markup layer: must coalesce into a single Undo entry on release rather than flooding the 100-item history stack.
- Straightening (`±45°`) + 90° rotation + crop: must preview live without black corner triangles and pass accurate post-crop/post-rotation dimensions to `ResizePanel`.
- Overwriting (`Simpan`) vs non-destructive sidecar vs `Simpan sebagai…`: overwriting must bake edits into disk, refresh DB metadata/thumbnail, and remove `.photopeak.json` so reopening does not double-apply edits; canceling Save As from the unsaved dialog must keep the editor open.
- EXIF preservation (`preserveExif` toggle) and `MarkupKind::Text` in Rust export: must actually render readable text and preserve/strip EXIF tags (with normalized Orientation=1) on JPEG/PNG/WebP exports.

---

### Task 1: Rust Pipeline — Straighten Auto-Zoom, Real Spatial Detail, Spot Heal, Red-Eye, Text Rendering & EXIF Preservation

**Files:**
- Create: `src-tauri/src/imaging/text_render.rs`
- Modify: `src-tauri/src/imaging/mod.rs`
- Modify: `src-tauri/src/imaging/pipeline.rs`
- Modify: `src-tauri/src/commands/imaging.rs`

**Interfaces:**
- Produces: `text_render::draw_text_rgba(buf: &mut RgbaImage, x: f32, y: f32, text: &str, font_size: f32, color: [u8; 4])`
- Produces: `pipeline::apply_edit_pipeline(source: &DynamicImage, params: &EditParams) -> DynamicImage` (with auto-zoomed straighten, Clarity/Sharpen/NR, ring-sampled Spot Heal, natural Red-Eye, scaled Markup, and `text_render::draw_text_rgba`)
- Produces: `pipeline::export_image_with_options_and_exif(img: &DynamicImage, dest_path: &Path, options: &ExportOptions, source_path: Option<&Path>) -> AppResult<()>`

- [ ] **Step 1: Write failing Rust unit tests in `src-tauri/src/imaging/pipeline.rs`**
  - `test_straighten_has_no_transparent_corners`: straightening a solid white image by `15.0` deg produces opaque pixels at `(0, 0)` and corners (no black/transparent triangles).
  - `test_spot_heal_removes_dark_blemish_center`: placing a dark spot at center `(24, 24)` on a bright `(220, 220, 220)` canvas and running `RetouchKind::SpotHeal` raises center luminance > 180 (proving it no longer samples itself).
  - `test_markup_text_draws_non_background_pixels`: drawing `MarkupKind::Text` with `"HI"` on a blank black canvas draws bright text pixels across multiple rows/columns (not a single underline).
  - `test_export_preserve_exif_copies_and_strips_metadata`: exporting a JPEG with an APP1 EXIF segment preserves `camera_make` when `preserve_exif: true` (and normalizes orientation to 1) and strips it when `preserve_exif: false`.
- [ ] **Step 2: Run `cargo test --manifest-path src-tauri\Cargo.toml imaging::pipeline::tests` to verify RED**
  - Expected: FAIL (missing tests/functions or assertions failing on current code).
- [ ] **Step 3: Implement `text_render.rs` and update `pipeline.rs` + `commands/imaging.rs`**
  - Add pure-Rust scalable anti-aliased ASCII/Latin-1 glyph renderer in `src-tauri/src/imaging/text_render.rs`.
  - Update `rotate_straighten_bilinear` to compute inscribed zoom factor `cos(|a|) + sin(|a|) * max(w/h, h/w)` so rotated frames have zero corner voids.
  - Upgrade `apply_spatial_detail` with distinct Clarity (radius-4 local contrast), Sharpen (3x3 unsharp mask), and edge-preserving Noise Reduction.
  - Fix `apply_retouch_ops` `SpotHeal` to sample from the clean outer ring (`dist_ring = r * 1.15 .. r * 1.6`) with inverse-distance + radial blending, and refine `RedEye` to darken/desaturate red iris without turning bright cyan.
  - Scale `stroke_width` and `font_size` in `apply_markup_layers` by `max(w, h) / 1280.0`, and call `text_render::draw_text_rgba` for `MarkupKind::Text`.
  - Implement EXIF APP1 / RIFF EXIF / PNG `eXIf` extraction + IFD0 Orientation=1 normalization in `export_image_with_options_and_exif`.
  - Update `render_edited_photo` in `commands/imaging.rs`: pass `source_path` for EXIF preservation; when overwriting `rec.path`, remove sidecar, regenerate thumbnail, and upsert refreshed metadata (`width`, `height`, `size_bytes`, `modified_at`, `orientation=1`) in DB.
- [ ] **Step 4: Run `cargo test --manifest-path src-tauri\Cargo.toml` and `cargo clippy --manifest-path src-tauri\Cargo.toml -- -D warnings`**
  - Expected: PASS with 0 warnings.

---

### Task 2: Frontend Pixel Engine (`previewRenderer.ts`) & Auto-Enhance/WB Parity (`imaging.ts`)

**Files:**
- Modify: `src/features/editor/previewRenderer.ts`
- Modify: `src/lib/ipc/imaging.ts`
- Modify: `src/stores/editorStore.ts`
- Test: `tests/unit/test_editor_engine.py` (or Playwright evaluation test in `tests/test_editor_production.py`)

**Interfaces:**
- Produces: `computeCanvasAutoEnhance(img: HTMLImageElement): LightParams` and `computeCanvasAutoWhiteBalance(img: HTMLImageElement): AutoWhiteBalanceResult`
- Produces: `processImageDataInPlace(imageData: ImageData, params: EditParams)` including Clarity, Sharpen, Noise Reduction, and monotone cubic Tone Curve LUT
- Produces: `renderGeometryToCanvas(...)` with straighten auto-zoom matching Rust
- Produces: `applyRetouchToImageData(...)` with ring-sampled Spot Heal and natural Red-Eye
- Produces: `drawMarkupLayersOnContext(...)` with proportional strokeWidth/fontSize scaling and accurate text bounding boxes

- [ ] **Step 1: Write failing Playwright test assertions for `previewRenderer` & `imaging` in `tests/test_editor_production.py`**
  - Verify Clarity/Sharpen/NR sliders visibly alter canvas pixel variance/output.
  - Verify `Luruskan` (straighten) changes canvas pixels immediately while still on the `Potong` tab without black corner triangles.
  - Verify Spot Heal on a synthetic blemish canvas raises center pixel brightness > 180.
  - Verify `autoEnhancePhoto` and `autoWhiteBalancePhoto` compute image-dependent values in browser mode (different images yield different results).
- [ ] **Step 2: Run `python tests/test_editor_production.py` to verify RED**
  - Expected: FAIL on missing/unimplemented preview math.
- [ ] **Step 3: Implement `previewRenderer.ts`, `imaging.ts`, and `editorStore.ts` updates**
  - Add monotone cubic spline curve interpolation (`buildCurveLut`) in `previewRenderer.ts`.
  - Add fast spatial pass in `processImageDataInPlace` for Clarity, Sharpen, and edge-preserving Noise Reduction.
  - Add straighten auto-zoom factor in `renderGeometryToCanvas`.
  - Fix `applyRetouchToImageData` Spot Heal ring sampling & natural Red-Eye.
  - Scale markup `strokeWidth` and `fontSize` by `Math.max(width, height) / 1280` in `drawMarkupLayersOnContext`.
  - Implement real canvas-based `autoEnhancePhoto` / `autoWhiteBalancePhoto` in `src/lib/ipc/imaging.ts` using a `128x128` offscreen canvas from the active `<img>` element (fallback to safe defaults only if image is unavailable).
  - Add `beginTransaction` / `commitTransaction` (or `pushHistory` coalescing) in `editorStore.ts` and `onValueCommit` in `Slider.tsx`.
- [ ] **Step 4: Run `npm run typecheck && npm run lint` and `python tests/test_editor_production.py`**
  - Expected: PASS.

---

### Task 3: Stage Alignment, Zoom/Pan, Slider Commit & Crop Tab (`EditorView`, `CropPanel`, `CropOverlay`, `Slider`)

**Files:**
- Modify: `src/components/ui/Slider.tsx`
- Modify: `src/features/editor/EditorView.tsx`
- Modify: `src/features/editor/EditorView.module.css`
- Modify: `src/features/editor/CropPanel.tsx`
- Modify: `src/features/editor/CropOverlay.tsx`
- Modify: `src/features/editor/editTypes.ts`
- Modify: `src/stores/editorStore.ts`

**Interfaces:**
- Produces: `SliderProps.onValueCommit?: (value: number) => void`
- Produces: `EditorState.beginHistoryBatch() / endHistoryBatch()` or `commitParams(..., pushHistory)` with drag commit so dragging sliders pushes 1 undo entry
- Produces: Shrink-wrapped `.canvasBox` inside `.canvasStage` so `CropOverlay`, `MarkupOverlay`, `RetouchOverlay`, and compare split align strictly with `<canvas>` bounds
- Produces: Custom aspect ratio `customAspectW` / `customAspectH` state in `CropPanel` and `editorStore`

- [ ] **Step 1: Add failing Playwright test cases in `tests/test_editor_production.py` for:**
  - Overlay alignment: `crop-overlay` bounding box matches `editor-preview-canvas` bounding box on non-square/portrait image (`abs(dx) <= 2, abs(dy) <= 2`).
  - `Kustom` crop aspect: selecting `crop-ratio-custom` reveals `crop-custom-w` & `crop-custom-h` `NumberField`s, changing them updates and locks crop rect aspect ratio.
  - Live straighten in Crop tab: adjusting `crop-slider-straighten` updates canvas immediately while `editor-tab-crop` is active.
  - Pan & Zoom: zooming in (>100%) allows resetting via zoom pill click and panning; dragging slider produces 1 undo step, not 20+.
  - Keyboard support on `editor-peek-original` (`Asli` button).
- [ ] **Step 2: Run `python tests/test_editor_production.py` to verify RED**
  - Expected: FAIL.
- [ ] **Step 3: Implement `Slider.tsx`, `EditorView.tsx`, `EditorView.module.css`, `CropPanel.tsx`, `CropOverlay.tsx`, `editorStore.ts`**
  - Wrap `previewCanvasRef` + overlays in a shrink-wrapped `.canvasBox` (`position: relative; display: inline-flex; max-width: 100%; max-height: 100%`) and sync `panX`/`panY` + wheel zoom + Space/middle-mouse or zoomed pan in `EditorView.tsx`.
  - Pass `applyCropNow` to straighten even when `activeTab === "crop"` (preview straighten live inside the canvas while keeping full rect visible for crop handles).
  - Add custom `W : H` `NumberField`s (`crop-custom-w`, `crop-custom-h`) in `CropPanel.tsx`, account for `rotateQuarterTurns` in `applyAspectPreset`, and compute effective post-crop/post-rotate dimensions for `ResizePanel`.
  - Fix `CropOverlay.tsx` locked-aspect dragging on all 4 corners + add 4 edge handles (`n`, `s`, `e`, `w`) and undo batching (`pointerDown` -> `pointerMove` `pushHistory=false` -> `pointerUp` commit).
- [ ] **Step 4: Run `npm run typecheck && npm run lint`, `python tests/test_tahap6_editor.py`, and `python tests/test_editor_production.py`**
  - Expected: PASS.

---

### Task 4: Adjust (`ToneCurveEditor`), Markup, Retouch, Resize & Save/Export/Sidecar Lifecycle

**Files:**
- Modify: `src/features/editor/AdjustPanel.tsx`
- Modify: `src/features/editor/ToneCurveEditor.tsx`
- Modify: `src/features/editor/MarkupPanel.tsx`
- Modify: `src/features/editor/MarkupOverlay.tsx`
- Modify: `src/features/editor/RetouchPanel.tsx`
- Modify: `src/features/editor/RetouchOverlay.tsx`
- Modify: `src/features/editor/ResizePanel.tsx`
- Modify: `src/features/editor/EditorView.tsx`
- Modify: `src/features/gallery/BatchEditDialog.tsx`

**Interfaces:**
- Produces: Smooth monotone curve preview in `ToneCurveEditor`, point removal on right-click/double-click, single undo commit on drag end.
- Produces: Interactive click-to-place text, editable selected layer text/strokeWidth/opacity, segment hit-testing, continuous drag-erase, `Delete`/`Backspace` removal, and undo coalescing in `MarkupOverlay`/`MarkupPanel`.
- Produces: Live brush cursor + `cloneSource` crosshair + drag painting + clone-source toast warning in `RetouchOverlay`/`RetouchPanel`.
- Produces: Real browser-mode full-res canvas export download in `EditorView.tsx` + `BatchEditDialog.tsx` real progress/validation, sidecar removal on `Simpan` overwrite, and safe `unsavedDialogOpen` handling when Save As is canceled.

- [ ] **Step 1: Add failing Playwright test cases in `tests/test_editor_production.py` for:**
  - `ToneCurveEditor`: adding & double-clicking a control point removes it, and drag commits 1 undo step.
  - `Markup`: clicking canvas with `Teks` tool places text at clicked coordinates; editing selected text & opacity updates layer; `Delete` removes selected layer; `select` drag-move can be undone in 1 step.
  - `Retouch`: `RetouchOverlay` displays brush cursor on hover and `clone-source-marker` after `Alt+Klik`; `ResizePanel` displays post-crop/post-rotate dimensions (`crop` 1:1 or `rotate 90°` updates `ResizePanel` source size).
  - `Save / Overwrite / Unsaved`: canceling Save As keeps editor open; `Simpan` (overwrite) clears dirty state & removes `.photopeak.json` so reopening does not duplicate edits; browser Save As produces a real image Blob download.
- [ ] **Step 2: Run `python tests/test_editor_production.py` to verify RED**
  - Expected: FAIL.
- [ ] **Step 3: Implement all updates across `AdjustPanel`, `ToneCurveEditor`, `MarkupPanel`, `MarkupOverlay`, `RetouchPanel`, `RetouchOverlay`, `ResizePanel`, `EditorView`, `BatchEditDialog`**
- [ ] **Step 4: Run full verification suite:**
  - `python C:\Users\Administrator\.gemini\config\scripts\check_syntax.py tests/test_editor_production.py` (or `python -m py_compile`)
  - `npm run typecheck`
  - `npm run lint`
  - `npm run build`
  - `cargo test --manifest-path src-tauri\Cargo.toml`
  - `cargo clippy --manifest-path src-tauri\Cargo.toml -- -D warnings`
  - `python tests/test_tahap6_editor.py`
  - `python tests/test_tahap7_editor_advanced.py`
  - `python tests/test_editor_production.py`
  - Expected: ALL PASS, zero native interactive elements, zero console/page errors.
