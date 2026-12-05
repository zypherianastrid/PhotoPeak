# PhotoPeak Editor Production-Ready Design Spec

**Date:** 2026-12-06
**Goal:** Bring every feature in PhotoPeak's Edit section (`EditorView`, all 6 inspector tabs, live preview renderer, non-destructive sidecar/save/export flow, and Rust `imaging` backend) to full production quality with zero placeholders ("pajangan"), matching preview and export output, and full browser/desktop parity.

## Scope & Problems Addressed

1. **Stage, Overlay Coordinate Alignment, Zoom & Pan (`EditorView`, `EditorView.module.css`, `CropOverlay`, `MarkupOverlay`, `RetouchOverlay`)**
   - Wrap `<canvas>` and overlays in a tight shrink-wrapped surface container sized identically to the rendered canvas so normalized `[0..1]` coordinates in Crop, Markup, Retouch, and Compare Split align pixel-for-pixel with the image regardless of stage aspect ratio.
   - Support wheel zoom (`Ctrl`+wheel or wheel on stage), click-to-reset `Fit` / `100%`, and pointer pan when zoomed (`zoomScale > 1`) via Space+drag or middle/hand pan without conflicting with Markup/Retouch/Crop tools.

2. **Undo/Redo Coalescing & Non-Flooding History (`Slider`, `editorStore`, `ToneCurveEditor`, `MarkupOverlay`)**
   - Support `onValueCommit` on `Slider` (or drag session commit in `editorStore`) so dragging a slider, tone curve control point, or moving a markup layer pushes a single Undo history entry on release instead of flooding the 100-item history stack on every pointer pixel.

3. **Potong (Crop) Tab (`CropPanel`, `CropOverlay`, `previewRenderer`, `pipeline.rs`)**
   - Add real `W : H` numeric inputs (`NumberField`) when `cropAspect === "custom"` and lock the crop rectangle to that exact custom aspect ratio.
   - Preview `straightenDeg` live while on the `Potong` tab with automatic framing/inscribed-box zoom so rotating does not leave black/transparent corner voids in preview or export.
   - Account for `rotateQuarterTurns` swapping image dimensions when computing aspect presets and passing effective output dimensions to `ResizePanel`.
   - Fix `CropOverlay` aspect-locked dragging on all 4 corners (`nw`, `ne`, `sw`, `se`) and add 4 edge handles (`n`, `s`, `e`, `w`) so the opposite anchor stays fixed and boundaries never break the locked ratio.

4. **Atur (Adjust) Tab (`AdjustPanel`, `ToneCurveEditor`, `previewRenderer`, `pipeline.rs`, `imaging.ts`)**
   - Implement real spatial **Clarity** (large-radius midtone local contrast), **Sharpen** (fine unsharp mask), and **Noise Reduction** (edge-preserving smoothing) in both `previewRenderer.ts` (live canvas) and `pipeline.rs` (Rust export).
   - Upgrade `ToneCurveEditor` to smooth monotone cubic interpolation matching the LUT, support deleting added control points (right-click or double-click, preserving `[0]` and `[last]` endpoints), and coalesce drag undo.
   - Implement real canvas-based **Auto Enhance** and **Auto White Balance** (Gray-World) in non-Tauri browser runtime (`imaging.ts`) instead of hardcoded constants.

5. **Markup Tab (`MarkupPanel`, `MarkupOverlay`, `previewRenderer`, `pipeline.rs`)**
   - Scale `strokeWidth` and `fontSize` proportionally to image reference size (`maxDim / 1280`) in both `previewRenderer.ts` and `pipeline.rs` so full-res exports match preview appearance.
   - Implement real bitmap/glyph text rendering in Rust `pipeline.rs` (`text_render.rs` pure-Rust anti-aliased scalable glyph rasterizer) instead of drawing a placeholder underline.
   - Support clicking on the canvas with the `Teks` tool to place text at the clicked coordinate, editing selected text layer's content, font size, color, stroke width, and opacity (`0.1..1.0`) in `MarkupPanel`, and `Delete`/`Backspace` shortcut to remove the selected layer.
   - Improve hit-testing to segment distance for `pen`/`highlighter`/`line`/`arrow` and support continuous drag-erasing with `eraser`.

6. **Retouch Tab (`RetouchPanel`, `RetouchOverlay`, `previewRenderer`, `pipeline.rs`)**
   - Fix **Spot Heal** in both TS and Rust to sample clean surrounding pixels along a ring outside radius `r` (radial boundary + texture blend) instead of sampling `cx + dx * 1.4` (which sampled the blemish center onto itself).
   - Improve **Red-Eye** correction in both TS and Rust to desaturate and naturally darken red iris pixels while preserving corneal specular highlights.
   - Add live circular brush cursor on `RetouchOverlay`, visible `+` marker for `cloneSource`, guidance toast if Clone is clicked before `Alt+Klik` sets a source, and continuous drag painting + operation count/undo.

7. **Ukuran (Resize) Tab & Save/Export/EXIF (`ResizePanel`, `EditorView`, `commands/imaging.rs`, `pipeline.rs`)**
   - Pass post-crop & post-rotation effective dimensions to `ResizePanel`.
   - Fix `handleSaveOverwrite` so overwriting `photo.path` removes `.photopeak.json` sidecar (preventing double-application on reopen), refreshes DB metadata & thumbnail cache in Rust, and updates editor clean state cleanly.
   - Implement real EXIF preservation in `pipeline.rs` when `options.preserve_exif == true` (copying JPEG APP1 EXIF / WebP EXIF / PNG eXIf from source while normalizing IFD0 Orientation to `1`, and stripping EXIF when `false`).
   - Implement real browser-mode file export (Canvas full-res render + Blob download) in `EditorView` and prevent `unsavedDialogOpen` from closing if Save As was canceled or failed.
   - Add keyboard support (`Enter`/`Space`) and `data-testid="editor-peek-original"` to the `Asli` hold-peek button.

## Global Constraints
- Zero native HTML interactive elements (`button`, `input`, `select`, `textarea`, `option`, `dialog`, `details`, `progress`); use `src/components/ui` primitives.
- Zero `any` in TypeScript (`npm run typecheck` and `npm run lint` clean).
- Zero `unwrap()` in Rust production code (`cargo test` and `cargo clippy -- -D warnings` clean).
- Preserve all existing `data-testid` attributes used by `tests/test_tahap6_editor.py`, `tests/test_tahap7_editor_advanced.py`, and `qa/e2e/`.
