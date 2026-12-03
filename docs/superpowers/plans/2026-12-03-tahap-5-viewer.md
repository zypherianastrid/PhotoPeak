# PhotoPeak Tahap 5 Implementation Plan — Photo Viewer

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build the full-featured Photo Viewer matching `PhotoPeak UI-project/Viewer.dc.html` with smooth zoom/pan, cursor-targeted zoom, minimap, filmstrip, slideshow, fullscreen/distraction-free mode, sliding Info panel (EXIF, GPS, RGB/Luminance histogram, star rating, tags), CLI/drag-drop/single-instance file opening, and Windows actions (clipboard, print, wallpaper, save as, delete).

**Architecture:**
- Backend (`src-tauri/src/`): Add `open_external_paths`, `save_viewer_transform`, `copy_image_to_clipboard`, `export_photo_copy`, `set_desktop_wallpaper`, and `open_with_default_app` commands running in `spawn_blocking`.
- State (`src/stores/viewerStore.ts`): Zustand store managing active `photoId`, photo list & neighbor preloading, `zoom` / `fitMode` / `pan`, `rotation` / `flipH` / `flipV`, `infoOpen`, `filmstripOpen`, `slideshowRunning` / `slideshowConfig`, `distractionFree`, and `detail` (`PhotoDetail`).
- UI (`src/features/viewer/`):
  - `ViewerView.tsx`: Top 56px toolbar, central viewport with drag-pan, wheel zoom toward cursor, double-click Fit⇄100%, hover prev/next arrows, floating zoom pill + preset popover, minimap, filmstrip, slideshow controller, and Info panel.
  - `ViewerInfoPanel.tsx`: Sliding 300px right panel matching `Viewer.dc.html` with EXIF metadata rows, live canvas/SVG RGB+Luminance histogram, 5-star interactive rating, GPS external map button, and interactive tag editor.

## Global Constraints
- Exact visual fidelity to `PhotoPeak UI-project/Viewer.dc.html`.
- Zero native HTML interactive elements.
- Zero `any` in TypeScript; zero `unwrap()` in Rust production code.
