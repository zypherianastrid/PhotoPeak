# PhotoPeak QA Test Scenarios (`qa/SCENARIOS.md`)

Generated from Fase 0 codebase & README inspection.

## Inventory Summary

### 1. Tauri Commands (`#[tauri::command]` — 43 total)
- **App / System (`src-tauri/src/commands/mod.rs`)**:
  - `get_app_info`, `get_launch_args`, `get_windows_accent_color`, `reveal_main_window`
- **Library & File Ops (`src-tauri/src/commands/library.rs`)**:
  - `add_library_folder`, `remove_library_folder`, `list_library_folders`, `scan_library`, `query_library_photos`, `get_photo_detail`
  - `toggle_favorite`, `set_photo_rating`, `set_photo_tags`
  - `list_albums`, `create_album`, `rename_album`, `delete_album`, `add_to_album`, `remove_from_album`, `set_album_cover`
  - `get_cache_info`, `clear_cache`
  - `delete_photos`, `rename_photo`, `batch_rename_photos`, `copy_photos_to_dir`, `move_photos_to_dir`, `open_in_explorer`
  - `save_viewer_transform`, `export_photo_copy`, `open_external_path`, `set_desktop_wallpaper`, `copy_image_to_clipboard`, `copy_rgba_to_clipboard`
  - `scan_all_pc_photos`, `cancel_pc_scan`
- **Imaging / Editor (`src-tauri/src/commands/imaging.rs`)**:
  - `auto_enhance_photo`, `auto_white_balance_photo`, `render_edited_photo`, `load_edit_sidecar`, `save_edit_sidecar`, `revert_photo_edits`, `batch_export_edited`

### 2. UI Views, Panels, & Dialogs
- **Shell**: `TitleBar` (drag region, minimize, maximize/restore, close), `Sidebar` (Collection, Folders, Albums, Favorites, Settings; `?showcase=1` for ComponentShowcase)
- **Gallery (`GalleryView`)**: Search bar, Extension multi-select Filter popover, Rating filter, Sort select, Date-grouped virtualized grid (`VirtualizedDateGrid`), Timeline scrubber, Pagination (*"Tampilkan 100 foto lainnya"*), Multi-select `SelectionToolbar` (Favorite, Add to Album, Copy, Move, Export, Batch Edit, Compare 2 photos, Rename, Delete), Dialogs (Rename, Delete confirm, Album picker, `BatchEditDialog`)
- **Folders (`FoldersView`)**: Add folder, Scan all PC photos / Cancel scan, Remove folder, Open folder photos
- **Albums (`AlbumsView`)**: Create album, Rename album, Delete album, Set album cover, Remove from album, Open album photos
- **Viewer (`ViewerView`)**: 3 top floating capsule cards (`< Koleksi`, centered title/metadata, action icons) + standalone **Edit** pill, Zoom control (`- XX% +`, Fit `0`, 100% `1`), Zoom-in hides all floating UI / Zoom-out restores UI, Center filmstrip dock, `ViewerInfoPanel` (EXIF, GPS map link, RGB histogram, Star rating, Custom tags), Slideshow (`Space`), Fullscreen (`F`), Rotate CW (`R`) / Save orientation, Copy image (`Ctrl+C`), Set wallpaper, Export copy, Rename dialog, Delete confirm dialog
- **Compare (`CompareView`)**: Side-by-side 2-photo comparison
- **Editor (`EditorView`)**: Tabs (`Atur`/Adjust, `Filter`, `Potong`/Crop, `Markup`, `Retouch`, `Resize`), Before/After split compare, Auto Enhance, Auto WB, RGB Tone Curve, HSL sliders, 18 filter presets + intensity, Undo/Redo (`Ctrl+Z`/`Ctrl+Y`), Save / Overwrite confirm / Save As dialog, Revert confirm dialog, Unsaved changes prompt on `Esc`
- **Settings (`SettingsView`)**: Appearance (Light/Dark/System theme, Windows Accent color swatches, Mica, Reduced Motion, Language ID/EN), Library & Cache (Add folder, Clear cache, Default zoom, Slideshow interval), Keyboard Shortcuts (Remap & Reset)

### 3. Keyboard Shortcuts
- Viewer: `ArrowLeft`/`ArrowRight`, `+`/`-`, `0`/`1`, `R`/`Shift+R`, `I`, `E`, `Space`, `F`, `Delete`, `Ctrl+C`, `Ctrl+P`, `Escape`
- Gallery: `Ctrl+F` (search), `Escape` (clear selection)
- Editor: `Ctrl+Z`, `Ctrl+Y`, `Ctrl+S`, `Escape`

---

## Test Scenarios

### S01: App Launch, Window Chrome & Tauri IPC Verification (Happy Path)
- **Area**: Startup / Shell / IPC
- **Steps**: Launch real Tauri app with `APP_E2E=1` and CDP enabled. Verify `window.__TAURI_INTERNALS__` exists, window is visible, `TitleBar` renders, zero console/page errors, zero native HTML form elements (`button,input,select,textarea,dialog`).
- **Expected**: App boots cleanly in Light mode, `get_app_info` & `list_library_folders` succeed via real Rust backend.

### S02: Folder Management & Indexing Real Fixtures (Happy Path)
- **Area**: FoldersView / Rust Indexer / Watcher
- **Steps**: Navigate to Folders (`nav-item-folders`). Click "Tambah Folder" (intercepted by `APP_E2E=1` to `qa/fixtures/photos`). Verify photos (JPG, PNG, SVG, WEBP, GIF, BMP, TIFF) are indexed, thumbnails render via `photopeak://` protocol without 404s, and `list_library_folders` persists.
- **Expected**: Photos appear in Collection grouped by date; thumbnails load cleanly.

### S03: Collection Browsing, Search, Multi-Extension Filter, Rating & Sort
- **Area**: GalleryView / VirtualizedDateGrid / SQLite Query
- **Steps**: Open Collection. Test search by filename, search with no results (empty state), search with special characters/emoji. Open Filter popover, toggle multiple extensions (`PNG`, `SVG`), filter by minimum star rating, change sort order (Newest, Oldest, Name, Size).
- **Expected**: Counts update accurately; empty state renders cleanly when 0 matches; no console errors.

### S04: Multi-Selection, Favorites, Albums & Batch Operations
- **Area**: GalleryView / SelectionToolbar / AlbumsView / File Ops
- **Steps**: Select multiple photos (Ctrl+Click / checkbox). Toggle Favorite -> check Favorites view. Add selected to new Album -> open Albums view -> rename album -> remove a photo -> delete album. Test Copy/Move/Rename on fixture copies and verify on disk.
- **Expected**: Changes reflect in UI and SQLite/disk; `SelectionToolbar` clears on `Escape`.

### S05: Viewer Navigation, Zoom State Machine & Transparent Assets
- **Area**: ViewerView / Filmstrip / Shortcuts
- **Steps**: Single-click a photo to open Viewer. Verify 3 floating top cards + standalone Edit pill + zoom pill + filmstrip. Press `+` (or click zoom in) -> verify all floating UI hides. Press `-` (zoom out) -> verify UI restores. Navigate with `ArrowRight`/`ArrowLeft` and filmstrip click. Open transparent PNG/SVG -> verify no checkerboard/border.
- **Expected**: Smooth zoom UI hide/restore; filmstrip highlights active photo; zero layout overlap.

### S06: Viewer Info Panel, EXIF, Rating, Tags & Actions
- **Area**: ViewerInfoPanel / Metadata / Clipboard
- **Steps**: Press `I` to open Info panel. Verify resolution, file size, EXIF/histogram render. Set star rating (1–5), add/remove custom tag, test Rotate (`R`), Copy image (`Ctrl+C`), Export copy (`APP_E2E=1` save path), Delete confirm cancel (`Esc`).
- **Expected**: Rating and tags persist across photo switch/reload; exported file exists on disk.

### S07: Slideshow & Fullscreen
- **Area**: ViewerView
- **Steps**: Press `Space` to start slideshow, verify auto-advance or toggle, press `Space` to stop. Press `F` to toggle fullscreen and `F` or `Escape` to exit.
- **Expected**: Slideshow and fullscreen toggle without errors or stuck UI.

### S08: Side-by-Side Compare View
- **Area**: CompareView
- **Steps**: Select 2 photos in Gallery, click Compare in `SelectionToolbar`. Verify both photos render side-by-side, exit back to Gallery.
- **Expected**: Compare view renders both images cleanly and exits via Back/`Escape`.

### S09: Non-Destructive Photo Editor (Adjust, Curve, HSL, Filters, Crop, Markup, Retouch, Resize)
- **Area**: EditorView / Rust Imaging Pipeline / Sidecar
- **Steps**: Click `Edit` from Viewer (`E`). Test Auto Enhance, Auto WB, Exposure/Contrast sliders, RGB Tone Curve, HSL band, Filter preset + intensity, Crop aspect ratio + Rotate/Flip, Markup brush, Retouch, Resize. Test Before/After split compare. Test Undo (`Ctrl+Z`) and Redo (`Ctrl+Y`). Save As (`APP_E2E=1` -> `qa/fixtures/out/edited.jpg`) and verify output file on disk. Test `Esc` with unsaved changes -> prompts dialog -> Cancel/Discard.
- **Expected**: Real-time preview updates; sidecar/export writes valid image to disk; Undo/Redo works.

### S10: Batch Edit & Export
- **Area**: BatchEditDialog / Rust `batch_export_edited`
- **Steps**: Select 2+ photos in Gallery, open Batch Edit, apply a filter preset, export to `qa/fixtures/out/batch/` (`APP_E2E=1`).
- **Expected**: Progress completes, exported files exist on disk.

### S11: Settings, Themes (Light/Dark/System), Accent Colors, Language (ID/EN) & Shortcuts
- **Area**: SettingsView / ThemeStore / i18n
- **Steps**: Open Settings. Switch Dark/Light/System theme, switch accent colors, toggle Reduced Motion, switch Language ID <-> EN, remap a shortcut and Reset shortcuts, check Cache info.
- **Expected**: Theme tokens and translations update immediately across all views; preferences persist.

### S12: Responsive Layout, Keyboard-Only Navigation & Accessibility (`axe-core`)
- **Area**: Cross-App / UX / A11y
- **Steps**: Resize window to small (`800x500`) and large (`1920x1080`). Run `axe-core` on Collection, Folders, Albums, Viewer, Editor, Settings. Check Tab focus visibility and target sizes (>= 28px).
- **Expected**: 0 `serious`/`critical` axe-core violations; no clipped/overlapping text; all interactive elements >= 28px or documented.

### S13: Error Paths & Edge Cases
- **Area**: Backend & Frontend Resilience
- **Steps**: Open corrupt/0-byte image file, non-existent path via IPC, empty album name, rapid repeated clicks on Next/Prev/Zoom, cancel PC scan mid-flight.
- **Expected**: Graceful error messages/toasts, 0 unhandled rejections, 0 Rust panics.
