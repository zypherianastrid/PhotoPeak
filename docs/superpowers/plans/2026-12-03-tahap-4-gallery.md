# PhotoPeak Tahap 4 Implementation Plan — Gallery, Folders, Albums & Favorites

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build the complete Gallery (`Koleksi`), `Folder`, `Album`, and `Favorit` views matching `PhotoPeak UI-project/Main.dc.html`, backed by Rust file/library commands and a virtualized date-grouped grid supporting 100k+ photos at 60fps.

**Architecture:**
- Backend (`src-tauri/src/`): Add `trash`-backed `delete_photos`, `rename_photo`, `batch_rename_photos`, `copy_photos_to_dir`, `move_photos_to_dir`, `set_album_cover`, and `open_in_explorer` commands, all running inside `spawn_blocking`.
- State (`src/stores/libraryStore.ts`): Zustand store managing photos, folders, albums, active filters, sort order, zoom/density/aspect-ratio settings, multi-selection (`Set<number>` + anchor index for Shift range), and IPC/demo fallback seamless adapter (`src/lib/ipc/libraryAdapter.ts`).
- UI (`src/features/gallery/`):
  - `GalleryHeader.tsx`: Title, custom `TextField` search (`Ctrl+F`), `Select` sort + direction toggle, Filter `Popover`, Grid options `Popover`, zoom `Slider`, `+ Tambah folder` primary `Button`.
  - `VirtualizedDateGrid.tsx`: Virtualized row-based renderer grouping photos by date (`Kamis, 3 Desember 2026 · 14 foto`) with sticky date headers, 4:3 / 1:1 aspect ratio, tight/spaced gap, marquee box drag-select, Ctrl/Shift/Click/Ctrl+A selection, hover/select animations, and ContextMenu.
  - `TimelineScrubber.tsx`: Right-edge `56px` year/month scrubber synced with scroll position and click/drag jump.
  - `SelectionToolbar.tsx`: Floating/inline bulk action bar (Favorite, Add to Album, Copy, Move, Export, Batch Rename, Delete with Dialog confirmation).
  - `FoldersView.tsx` & `AlbumsView.tsx`: Folder tree + add/remove/open-in-Explorer, Album grid + create/rename/delete/cover selection.

## Global Constraints
- Exact visual fidelity to `PhotoPeak UI-project/Main.dc.html`.
- Zero native HTML interactive elements.
- Zero `any` in TypeScript; zero `unwrap()` in Rust production code.

---

### Task 1: Rust Bulk File & Album Cover Commands (TDD)
- Add unit/integration test in `src-tauri/tests/backend_tahap3.rs` (or `backend_tahap4.rs`) for `rename_photo`, `batch_rename_photos`, `copy_photos_to_dir`, `move_photos_to_dir`, and `set_album_cover`.
- Implement in `library/db.rs` & `commands/library.rs`, wire into `lib.rs`.

### Task 2: Failing Playwright E2E Test (TDD RED)
- Write `tests/test_tahap4_gallery.py` exercising Koleksi date groups, scrubber jump, search (`Ctrl+F`), sort, filter popover, zoom/density/ratio toggles, single/Ctrl/Shift/Ctrl+A/marquee selection, bulk favorite, album creation/rename/delete/add-photo, bulk rename dialog, delete confirmation dialog, and Folder view.

### Task 3: Library Store, Virtualized Date Grid, Scrubber & Selection Bar
- Build `src/lib/ipc/libraryAdapter.ts`, `src/stores/libraryStore.ts`, `VirtualizedDateGrid.tsx`, `TimelineScrubber.tsx`, `SelectionToolbar.tsx`, `BulkRenameDialog.tsx`.

### Task 4: GalleryView, FoldersView, AlbumsView & AppShell Integration
- Build `GalleryView.tsx`, `FoldersView.tsx`, `AlbumsView.tsx`, and wire into `AppShell.tsx` for `collection`, `folders`, `albums`, `favorites` nav tabs + `Ctrl+F` shortcut.

### Task 5: Full Verification
- Run `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`.
- Run `check_syntax.py`, `npm run typecheck`, `npm run lint`, `npm run build`, and Playwright tests (`tahap1`, `tahap2`, `tahap4`).
