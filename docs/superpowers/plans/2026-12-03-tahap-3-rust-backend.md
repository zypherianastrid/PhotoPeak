# PhotoPeak Tahap 3 Implementation Plan — Rust Backend & Custom Image Protocol

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build the complete Rust backend for PhotoPeak: SQLite metadata & album store (`rusqlite`), EXIF extractor (`kamadak-exif`), parallel SIMD thumbnail generator & disk cache (`rayon` + `fast_image_resize`), folder indexer (`walkdir`), real-time filesystem watcher (`notify`), custom `photopeak://` image/thumbnail protocol, and strongly-typed Tauri commands + TypeScript IPC bindings.

**Architecture:**
- `src-tauri/src/error.rs`: Structured `AppError` serialized to frontend `{ code, message }`, no `unwrap()` in production code.
- `src-tauri/src/metadata/mod.rs`: Extracts image dimensions, EXIF orientation (1-8), capture timestamp, camera/lens, exposure settings, and GPS coordinates.
- `src-tauri/src/library/db.rs`: SQLite WAL database managing `folders`, `photos`, `tags`, `photo_tags`, `albums`, `album_photos` with indexed queries.
- `src-tauri/src/library/thumbnail.rs`: Deterministic disk-cached WebP thumbnails (`256px` / `512px` max edge) resized with `fast_image_resize` and batched via `rayon`, applying EXIF orientation.
- `src-tauri/src/library/indexer.rs`: Recursive `walkdir` scanner in `spawn_blocking`, emitting `photopeak://index-progress` events.
- `src-tauri/src/library/watcher.rs`: Real-time `notify` watcher updating SQLite & emitting `photopeak://library-changed`.
- `src-tauri/src/protocol.rs`: Asynchronous `photopeak://` custom URI scheme serving cached thumbnails (`photopeak://localhost/thumb/<id>`) and full images (`photopeak://localhost/image/<id>`) without base64, strictly scoped to indexed photos.
- `src/lib/ipc/library.ts`: Matching TypeScript interfaces, IPC invoke wrappers, and protocol URL builders.

## Global Constraints
- All heavy image/DB/filesystem work runs on `tokio::task::spawn_blocking` / `rayon` threads.
- Zero `unwrap()` on production paths; clean `cargo clippy -- -D warnings`.
- Strict TypeScript (`noImplicitAny`, `exactOptionalPropertyTypes`, zero `any`).

---

### Task 1: Dependencies & Failing Rust Unit Tests (TDD RED)
- Update `src-tauri/Cargo.toml` with `image`, `fast_image_resize`, `rayon`, `kamadak-exif`, `walkdir`, `notify`, `rusqlite` (`bundled`), `trash`, `sha2`, `urlencoding` (or simple percent-decode).
- Write unit tests for `metadata`, `library::db`, `library::thumbnail`, `library::indexer`, `library::watcher`, and `protocol` request routing.

### Task 2: Error Types, Metadata EXIF, and SQLite Store
- Implement `AppError`, `metadata::extract_metadata`, `library::db::LibraryDb` (schema migrations, folder/photo/tag/album CRUD, query sorting & filtering).

### Task 3: Parallel Thumbnail Cache, Indexer & Watcher
- Implement `library::thumbnail` (EXIF orientation + `fast_image_resize` + `rayon` + disk cache), `library::indexer`, and `library::watcher` (`notify`).

### Task 4: Custom Protocol, Tauri Commands & TypeScript IPC
- Implement `protocol.rs` (`photopeak://`), `commands/library.rs`, wire into `lib.rs` & `state.rs`, and create `src/lib/ipc/library.ts`.

### Task 5: Full Verification
- Run `cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test`.
- Run `check_syntax.py`, `npm run typecheck`, `npm run lint`, `npm run build`, and Playwright verification (including protocol URL helper & E2E checks).
