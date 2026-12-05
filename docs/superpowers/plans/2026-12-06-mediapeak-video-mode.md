# MediaPeak Rebrand & Advanced Video Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebrand the application to **MediaPeak** and add multi-extension video indexing, HTTP Range streaming, gallery video filtering, and a custom **VideoPlayer** with an **Advanced Video Mode**.

**Architecture:** Update Rust backend (`indexer.rs`, `protocol.rs`, `lib.rs`, `pipeline.rs`, `tauri.conf.json`) to index video extensions, serve `mediapeak://` with HTTP `206 Partial Content` byte-range streaming, and migrate DB/sidecar names cleanly. On the frontend, add `mediaTypes.ts`, update Gallery filtering & grid badges, and embed `VideoPlayer.tsx` inside `ViewerView.tsx` when viewing video items.

**Tech Stack:** React 19, TypeScript, Zustand, CSS Modules, HTML5 `<video>` + Web Audio API, Rust + Tauri 2, Python + Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-mediapeak-video-mode-design.md`

## Global Constraints
- Zero native HTML interactive elements (`button`, `input`, `select`, `textarea`, `option`, `dialog`, `details`, `progress`).
- Zero `any` in TypeScript; `npm run typecheck`, `npm run lint`, `npm run build` must pass.
- Zero `unwrap()` in Rust production code; `cargo test` and `cargo clippy -- -D warnings` must pass.

## Review Focus
- Video seeking in Tauri `mediapeak://` protocol: `Range: bytes=X-Y` and `bytes=X-` must return `206 Partial Content` with exact `Content-Range` and `Accept-Ranges: bytes` without loading entire multi-GB files into memory.
- Unsupported video codecs (e.g. `.mkv` / `.avi` with HEVC/AC3 in WebView2): must not crash or hang; must show a clear fallback UI with external player action.
- Zero native interactive controls: `<video>` must use `controls={false}` and all player buttons/sliders must use `src/components/ui`.
- Existing image viewer, photo editor, and gallery tests must continue passing after rebranding to `MediaPeak` and `mediapeak://`.

---

### Task 1: Rust Backend Rebrand (`MediaPeak` / `mediapeak://`), Video Indexing & HTTP Range Streaming

**Files:**
- Modify: `src-tauri/Cargo.toml`
- Modify: `src-tauri/tauri.conf.json`
- Modify: `src-tauri/capabilities/default.json`
- Modify: `src-tauri/src/lib.rs`
- Modify: `src-tauri/src/protocol.rs`
- Modify: `src-tauri/src/library/indexer.rs`
- Modify: `src-tauri/src/library/thumbnail.rs`
- Modify: `src-tauri/src/library/file_ops.rs`
- Modify: `src-tauri/src/imaging/pipeline.rs`
- Modify: `src-tauri/tests/backend_tahap3.rs` (update `photopeak://` or protocol assertions if any)

**Interfaces:**
- Produces: `indexer::is_supported_video(path: &Path) -> bool` and `indexer::is_supported_media(path: &Path) -> bool`
- Produces: `protocol::resolve_protocol_response_with_range(db, cache_dir, uri_path, range_header)` returning status `200` or `206`, `Content-Range`, `Accept-Ranges`

- [ ] **Step 1: Write failing Rust unit tests in `src-tauri/src/protocol.rs` and `src-tauri/src/library/indexer.rs`**
  - `test_video_extensions_supported`: `mp4`, `mkv`, `webm`, `mov`, `avi`, `m2ts` return `true` for `is_supported_video` and `is_supported_media`.
  - `test_protocol_range_206_partial_content`: requesting `Range: bytes=4-9` on a 16-byte media file returns status `206`, `content_range == Some("bytes 4-9/16")`, `bytes.len() == 6`.
- [ ] **Step 2: Run `cargo test --manifest-path src-tauri\Cargo.toml` to verify RED**
- [ ] **Step 3: Implement Rust rebrand, video indexing, and HTTP Range `206` protocol streaming**
- [ ] **Step 4: Run `cargo test --manifest-path src-tauri\Cargo.toml` and `cargo clippy --manifest-path src-tauri\Cargo.toml -- -D warnings`**
  - Expected: PASS with 0 warnings.

---

### Task 2: Frontend Rebrand (`MediaPeak`), Media Types & Gallery Video Filtering

**Files:**
- Create: `src/components/icons/MediaPeakLogo.tsx`
- Create: `src/lib/ipc/mediaTypes.ts`
- Modify: `package.json`, `index.html`, `src/App.tsx`, `src/components/layout/TitleBar.tsx`, `src/components/icons/PhotoPeakLogo.tsx`, `src/features/settings/SettingsView.tsx`, `src/features/editor/EditorView.tsx`, `src/lib/ipc/library.ts`, `src/lib/ipc/libraryAdapter.ts`, `src/lib/ipc/window.ts`, `src/features/gallery/GalleryView.tsx`, `src/features/gallery/VirtualizedDateGrid.tsx`, `src/features/gallery/VirtualizedDateGrid.module.css`, `src/components/ui/Icon.tsx`

- [ ] **Step 1: Add failing Playwright test `tests/test_mediapeak_video.py` checking:**
  - Titlebar & app title display `MediaPeak` (no `PhotoPeak` branding in titlebar).
  - Gallery media type filter (`media-filter-all`, `media-filter-photo`, `media-filter-video`) filters video items (`DEMO_VIDEO_*.mp4` / `.webm` / `.mkv`) and displays video badge.
- [ ] **Step 2: Run `python tests/test_mediapeak_video.py` to verify RED**
- [ ] **Step 3: Implement frontend rebrand, `mediaTypes.ts`, Gallery filter & video tile badges, and browser demo video items**
- [ ] **Step 4: Run `npm run typecheck && npm run lint`**

---

### Task 3: VideoPlayer & Advanced Video Mode (`VideoPlayer.tsx`, `ViewerView.tsx`)

**Files:**
- Create: `src/features/viewer/VideoPlayer.tsx`
- Create: `src/features/viewer/VideoPlayer.module.css`
- Modify: `src/features/viewer/ViewerView.tsx`
- Modify: `tests/test_mediapeak_video.py`

- [ ] **Step 1: Add failing assertions in `tests/test_mediapeak_video.py` for:**
  - Opening a video item in Viewer mounts `video-player` with `<video controls={false}>` (zero native controls).
  - Play/Pause (`video-play-btn`), Mute (`video-mute-btn`), Seekbar (`video-seek-slider`), and Advanced Video Mode toggle (`video-advanced-toggle`) work.
  - Advanced Video Mode panel exposes Frame Step (`video-step-back`, `video-step-forward`), Playback Speed (`video-speed-select` / `0.25x..4x`), A-B Loop (`video-ab-set-a`, `video-ab-set-b`, `video-ab-clear`), Audio Boost (`video-boost-slider`), Visual Adjustments (Brightness/Contrast/Saturation/Rotate/Flip), and Capture Frame (`video-capture-btn`).
- [ ] **Step 2: Run `python tests/test_mediapeak_video.py` to verify RED**
- [ ] **Step 3: Implement `VideoPlayer.tsx`, `VideoPlayer.module.css`, and wire into `ViewerView.tsx`**
- [ ] **Step 4: Run full verification (`python -m py_compile`, `npm run typecheck`, `npm run lint`, `npm run build`, `cargo test`, `cargo clippy`, and all Playwright suites)**
