# MediaPeak Rebrand & Advanced Video Mode Design Spec

**Date:** 2026-12-06
**Goal:** Rebrand PhotoPeak to **MediaPeak** across frontend, Tauri configuration, and Rust backend, and add full video library indexing, HTTP Range streaming, gallery video filtering, and a custom **Video Player** with an **Advanced Video Mode**.

## 1. Rebrand (`PhotoPeak` → `MediaPeak`)
- **Branding & UI**: Update `index.html`, `TitleBar.tsx`, `MediaPeakLogo.tsx` (`MediaPeakAppIcon`, `MediaPeakWordmark`), `SettingsView.tsx`, and `EditorView.tsx` to `MediaPeak` (`.mediapeak.json` sidecar with fallback read for legacy `.photopeak.json`).
- **Tauri & Rust**: Update `package.json`, `Cargo.toml`, `tauri.conf.json` (`productName: "MediaPeak"`, `identifier: "com.mediapeak.app"`, `title: "MediaPeak"`, CSP `mediapeak:` + `media-src`, file associations including video extensions), `lib.rs` (`mediapeak://` protocol & events, `mediapeak.db` with automatic migration from `photopeak.db`), and `capabilities/default.json`.

## 2. Multi-Extension Video Support & HTTP Range Streaming
- **Extensions**: `mp4`, `m4v`, `webm`, `mkv`, `mov`, `avi`, `wmv`, `flv`, `ogv`, `3gp`, `ts`, `mts`, `m2ts`, `mpg`, `mpeg`.
- **Indexer & Watcher (`indexer.rs`, `lib.rs`, `file_ops.rs`)**: Index both image and video extensions via `is_supported_media(path)`. `thumbnail.rs` returns a clean fallback for video files without failing indexing.
- **Protocol (`protocol.rs`, `lib.rs`)**: Support HTTP `Range: bytes=start-end` (`206 Partial Content`, `Content-Range`, `Accept-Ranges: bytes`, chunked up to 4 MiB per response) so `<video>` seeking and scrubbing work smoothly on large video files.
- **Gallery (`GalleryView.tsx`, `VirtualizedDateGrid.tsx`, `libraryAdapter.ts`)**: Add media type filter (`Semua`, `Foto`, `Video`), video extension filter chips, video play badge on tiles, and mock video items in browser demo mode.

## 3. Video Player & Advanced Video Mode (`VideoPlayer.tsx`, `ViewerView.tsx`)
- **Zero Native Controls**: Use `<video controls={false}>` with custom `src/components/ui` controls (`assert_no_native_interactive` compliant).
- **Standard Controls**: Play/Pause, seekbar (`Slider`) with `MM:SS.ms` timecode, Skip `±5s`, Volume + Mute, Picture-in-Picture, Fullscreen, and `Mode Video Lanjutan` toggle (`video-advanced-toggle`).
- **Advanced Video Mode**:
  - Frame-by-frame stepping (`-1f` / `+1f`, `,` / `.`).
  - Playback speed selector (`0.25x`, `0.5x`, `1x`, `1.25x`, `1.5x`, `2x`, `4x`).
  - A-B Loop (`Set A`, `Set B`, toggle active, `Clear`).
  - Audio Gain Boost (`0% – 200%` via Web Audio `GainNode`).
  - Live Video Visuals (Brightness, Contrast, Saturation, Rotate 90°, Flip H/V, Fit/Fill).
  - Frame Snapshot Capture (`Capture Frame` → PNG).
  - Graceful fallback UI when a container/codec is unsupported by Chromium/WebView2 with external open action.
