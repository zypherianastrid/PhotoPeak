# PhotoPeak

**Modern, fast, and lightweight Photo Viewer & Non-Destructive Photo Editor for 64-bit Windows 10 & 11** built with **Tauri 2**, **Rust**, **React 19**, **TypeScript**, and **Zustand**.

[![Version](https://img.shields.io/badge/version-0.1.1-2563eb.svg)](https://github.com/zypherianastrid/PhotoPeak/releases)
[![Platform](https://img.shields.io/badge/platform-Windows%20x64-0ea5e9.svg)](https://github.com/zypherianastrid/PhotoPeak/releases)
[![Stack](https://img.shields.io/badge/stack-Tauri%202%20%C2%B7%20Rust%20%C2%B7%20React%2019-16a34a.svg)](#tech-stack--architecture)

> **Download Installer:** Grab [`PhotoPeak_0.1.1_x64-setup.exe`](https://github.com/zypherianastrid/PhotoPeak/releases/latest) (NSIS 64-bit Setup with PhotoPeak icon & automatic Windows image file associations) from **[GitHub Releases](https://github.com/zypherianastrid/PhotoPeak/releases)**.

---

## Visual Showcase

### Image Viewer (Light & Dark Mode)

Minimalist fullscreen canvas with 3 floating capsule cards, a standalone **Edit** pill button, compact zoom control (`- XX% +`), center filmstrip dock, and borderless transparent rendering for PNG/SVG/WebP assets. Zooming in automatically hides all floating controls; zooming out immediately brings them back.

| Light Mode (Default) | Dark Mode |
| :---: | :---: |
| ![PhotoPeak Viewer Light Mode](docs/screenshots/03-viewer-light.png) | ![PhotoPeak Viewer Dark Mode](docs/screenshots/04-viewer-dark.png) |

### Photo Info & EXIF Panel

Toggle with `I` or the Info icon to inspect resolution, file size, camera/lens metadata, GPS coordinates, RGB histogram, star ratings, and custom tags.

![PhotoPeak Viewer Info Panel](docs/screenshots/05-viewer-info-panel.png)

### Collection & Multi-Extension Filter

High-speed virtualized date-grouped photo grid with paginated batching (100 photos per load with *"Tampilkan 100 foto lainnya"*), single-click open to Viewer, long-press multi-selection, and multi-select extension filtering (`JPG`, `PNG`, `WEBP`, `AVIF`, `SVG`, and more).

| Collection (Light Mode) | Collection Dark + Extension Filter |
| :---: | :---: |
| ![PhotoPeak Collection Light Mode](docs/screenshots/01-collection-light.png) | ![PhotoPeak Collection Dark Filter](docs/screenshots/02-collection-dark-filter.png) |

### Non-Destructive Photo Editor

Interactive side-by-side split comparison, one-click Auto Enhance & Auto White Balance, RGB Tone Curve, HSL sliders, 18 built-in filter presets, Crop & Straighten, Markup annotations, Retouch, and Batch Export.

| Adjustments & Split Compare | Filter Presets |
| :---: | :---: |
| ![PhotoPeak Editor Adjust](docs/screenshots/06-editor-adjust.png) | ![PhotoPeak Editor Filters](docs/screenshots/07-editor-filters.png) |

### Folder Management & Dynamic Windows Appearance

Scan the entire PC or manage individual folders, switch Light / Dark / System themes, and sync automatically with Windows DWM wallpaper accent color.

| Folders | Appearance & Settings |
| :---: | :---: |
| ![PhotoPeak Folders](docs/screenshots/08-folders.png) | ![PhotoPeak Settings](docs/screenshots/09-settings.png) |

---

## Key Features

- **Minimalist Floating Viewer:**
  - Fullscreen photo stage with 3 separated top cards (`< Koleksi`, centered photo title/metadata, action icons pill) plus a standalone primary **Edit** pill.
  - Smooth zoom state machine: Zoom In hides all overlay controls; Zoom Out immediately restores them; Zoom In hides them again.
  - Pure transparent rendering without checkerboard boxes or borders around `.png`, `.svg`, `.webp`, etc.
  - Slideshow playback (`fade` / `slide`), lossless orientation saving, copy to clipboard, set as Windows desktop wallpaper, print, and export.
- **High-Performance Virtualized Library:**
  - Smooth rendering for thousands of photos via row-virtualized date grouping and native disk thumbnail caching.
  - Paginated Koleksi view (100 items initial render + *"Tampilkan 100 foto lainnya"* button).
  - Single-click opens photo Viewer immediately; long-press (420ms) or Ctrl+Click enters multi-selection mode.
  - Multi-extension filter + minimum star rating + instant filename/date/camera search.
- **Windows Integration & Shell:**
  - Instant splash-free startup (`visible: false` -> reveal ready frame in React) preventing white/black startup flashes.
  - Live **Dynamic Windows Accent Color** automatically following Windows DWM/wallpaper accent color changes.
  - Opening any file externally (e.g., from Windows Explorer) scans **only photos in the outer parent folder** (skipping nested subfolders) and opens the Viewer directly with Info panel closed.
  - Registered Windows file associations via NSIS for **18 image formats**:
    `.jpg`, `.jpeg`, `.jpe`, `.jfif`, `.png`, `.apng`, `.webp`, `.avif`, `.aviv`, `.gif`, `.bmp`, `.dib`, `.tif`, `.tiff`, `.ico`, `.svg`, `.tga`, `.qoi`.
- **Non-Destructive Photo Editor:**
  - **Potong (Crop & Transform):** Preset aspect ratios (`16:9`, `4:3`, `1:1`, etc.), straighten, rotate, flip.
  - **Atur (Adjustments):** Auto Enhance, Auto WB, Exposure, Brightness, Contrast, Highlights, Shadows, Whites, Blacks, Saturation, Vibrance, RGB Tone Curve, Sharpen, Clarity, Vignette.
  - **Filter:** 18 real-time color grading presets with intensity slider.
  - **Markup, Retouch & Resize:** Non-destructive drawing, clone/heal retouch, batch export, undo/redo history, and split Before/After comparison.

---

## Keyboard Shortcuts

| Context | Shortcut | Action |
| :--- | :--- | :--- |
| Viewer | `←` / `→` | Previous / Next photo |
| Viewer | `+` / `-` | Zoom In (hide UI) / Zoom Out (reveal UI) |
| Viewer | `0` / `1` | Fit to screen / 100% actual size |
| Viewer | `R` / `Shift+R` | Rotate 90° CW / Reset transform |
| Viewer | `I` | Toggle Info & EXIF panel |
| Viewer | `E` | Enter Editor |
| Viewer | `Space` / `F` | Slideshow / Fullscreen |
| Editor | `Ctrl+Z` / `Ctrl+Y` | Undo / Redo |
| Editor | `Esc` | Exit back to Viewer (prompts if unsaved) |

---

## Tech Stack & Architecture

- **Desktop Runtime & Backend:** Tauri 2, Rust (`image`, `fast_image_resize`, `walkdir`, `rusqlite`/JSON index, Windows Win32 DWM/Explorer IPC)
- **Frontend UI:** React 19, TypeScript (`strict`, `exactOptionalPropertyTypes`), Zustand, CSS Modules with design tokens (`Light` / `Dark` / `Windows Accent`)
- **Automated Verification:** Python Playwright E2E suite covering all 14 stages (`tests/test_tahap1_*.py` – `tests/test_tahap14_*.py`)

---

## Development & Building

### Prerequisites

- **Node.js 20+** and **npm**
- **Rust (stable MSVC toolchain)** on Windows
- **Python 3.10+** + `playwright` (for E2E tests)

### Install & Run in Dev Mode

```powershell
npm install
npm run tauri dev
```

### Typecheck, Lint, Format & Test

```powershell
npm run format:check
npm run typecheck
npm run lint
npm run build
```

Run the Playwright E2E tests sequentially:

```powershell
python tests/test_tahap14_viewer_floating_filter_sidebar.py
```

### Build Windows x64 Installer

```powershell
# Using the helper batch script:
.\build-installer.bat

# Or directly via npm:
npm run tauri build
```

Outputs are generated under:
- `src-tauri/target/release/bundle/nsis/PhotoPeak_0.1.1_x64-setup.exe` (NSIS Setup 64-bit)
- `src-tauri/target/release/bundle/msi/PhotoPeak_0.1.1_x64_en-US.msi` (MSI 64-bit)
