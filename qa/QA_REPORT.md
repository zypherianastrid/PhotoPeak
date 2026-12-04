# PhotoPeak QA Audit Report (`qa/QA_REPORT.md`)

**Mode Uji:**
- **Rust Backend & Integration:** `cargo test` (27 tests), `cargo clippy -- -D warnings`.
- **Frontend UI & E2E (Partial Coverage):** `vite dev` + Playwright Chromium (`ui_only_fallback`), karena peluncuran jendela Tauri WebView2 (`photopeak.exe` dev maupun release) di dalam sandbox agen terblokir isolasi Windows Job Object (`IsProcessInJob: True` → `WebView2 error: HRESULT(0x80070578) Invalid window handle`). Lihat bagian **Tidak Teruji**.

---

## Ringkasan Temuan

| ID | Severity | Area | Langkah Reproduksi | Harapan vs Aktual | Bukti | Dugaan Akar Masalah | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| QA-01 | Critical | A11y / Popover & Menu (`GalleryView`, `ViewerView`, `EditorView`) | Buka Koleksi / Viewer / Editor lalu jalankan `axe-core` | Harapan: `aria-expanded` & `aria-haspopup` hanya di elemen ber-`role` valid.<br>Aktual: Diperbaiki dengan menghapus `aria-expanded`/`aria-haspopup` dari `<div>` wrapper non-semantik di `Popover.tsx` dan `Menu.tsx`. | `qa/logs/e2e_summary.json`, `qa/screenshots/s01_startup.png`, `qa/screenshots/s05_viewer_default.png` | `Popover`/`Menu` menaruh atribut ARIA pada `<div>` wrapper tanpa `role`. | Fixed |
| QA-02 | Critical | A11y / `VirtualizedDateGrid` | Buka Koleksi dan jalankan `axe-core` | Harapan: Struktur ARIA list valid (`role="list"` → `role="listitem"`).<br>Aktual: Diperbaiki; `virtual-photo-grid` memakai `role="list"`, `.tileWrap` memakai `role="listitem"`, dan `.tile` memakai `role="button"` + `aria-pressed`. | `qa/logs/e2e_summary.json`, `qa/screenshots/s01_startup.png` | `role="option"` dipakai tanpa parent `role="listbox"` dan bercampur dengan `role="button"`. | Fixed |
| QA-03 | Critical | A11y / `FoldersView` | Buka menu Folder dan jalankan `axe-core` | Harapan: Container `role="list"` berisi `role="listitem"`, dan `TreeItem` berada di dalam `role="tree"`.<br>Aktual: Diperbaiki di `FoldersView.tsx`. | `qa/logs/e2e_summary.json`, `qa/screenshots/s02_folders.png` | `folderList` memakai `role="tree"` langsung membungkus `.folderRow` yang berisi `role="button"`. | Fixed |
| QA-04 | Serious | A11y / `VirtualizedDateGrid`, `AlbumsView`, `AdjustPanel` | Buka Koleksi, Album, dan Editor → Atur, lalu jalankan `axe-core` | Harapan: Tidak ada kontrol interaktif bersarang (`nested-interactive`).<br>Aktual: Diperbaiki dengan memisahkan tombol sekunder sebagai sibling di `VirtualizedDateGrid.tsx`, `AlbumsView.tsx`, dan `AdjustPanel.tsx`. | `qa/logs/e2e_summary.json`, `qa/screenshots/s09_editor_adjust.png` | Tombol sekunder ditempatkan sebagai child DOM dari elemen interaktif utama. | Fixed |
| QA-05 | Serious | A11y / `EditorView` Tab Contrast | Buka Editor (Light mode) dan jalankan `axe-core` | Harapan: Kontras teks tab aktif >= 4.5:1 (WCAG AA).<br>Aktual: Diperbaiki di `EditorView.module.css` memakai `var(--color-text-primary)`. | `qa/logs/e2e_summary.json`, `qa/screenshots/s09_editor_adjust.png` | `--color-accent` terang dipakai langsung di atas `--color-bg-elevated`. | Fixed |
| QA-06 | Medium | UX / Target Klik < 28px (`VirtualizedDateGrid`) | Pindai ukuran target interaktif di Koleksi | Harapan: Target klik tile >= 28px.<br>Aktual: `.checkBadge` & `.favPill` diperbesar hit-areanya menjadi `28x28px` di `VirtualizedDateGrid.module.css`. | `qa/logs/e2e_summary.json`, `qa/screenshots/s01_startup.png` | Ukuran hit-area disamakan dengan ukuran ikon visual `18px`. | Fixed |
| QA-07 | Medium | UX / Keyboard Escape di `CompareView` | Pilih 2 foto → Bandingkan → tekan `Esc` | Harapan: `Esc` keluar dari `CompareView` kembali ke Koleksi.<br>Aktual: Ditambahkan listener `Escape` di `CompareView.tsx` dan diverifikasi di `qa/e2e/test_regressions.py`. | `qa/logs/e2e_summary.json`, `qa/screenshots/s01_startup.png` | `CompareView` belum mendaftarkan listener `keydown` untuk `Escape`. | Fixed |

---

## Friksi UX
1. **Hit-area kecil pada tile foto (`14x14px` & `25x25px`):** Telah diperbesar menjadi `28x28px` dengan `padding: 5px; background-clip: content-box` agar tampilan tetap ringkas tetapi mudah diklik.
2. **Kontras tab aktif Editor di Light mode:** Telah diganti ke `var(--color-text-primary)` dengan `font-weight: semibold` sehingga jauh lebih jelas dibaca.

---

## Tidak Teruji (Jujur & Terdokumentasi)
1. **Live Tauri WebView2 (Dev & Release build) via CDP:**
   - **Alasan:** Di lingkungan sandbox agen, proses berjalan di dalam Windows Job Object dengan isolasi UI handle (`IsProcessInJob: True`), sehingga `CreateCoreWebView2Controller` gagal dengan `WebView2 error: WindowsError(Error { code: HRESULT(0x80070578), message: "Invalid window handle." })` bahkan pada binary `src-tauri/target/release/photopeak.exe` yang belum diubah.
   - **Dampak:** Protokol `photopeak://`, `APP_E2E=1` end-to-end dengan SQLite & disk nyata di WebView2, serta titlebar native/single-instance tidak dapat diverifikasi di jendela WebView2 langsung dari sandbox ini. Backend Rust diverifikasi melalui `cargo test` (27 test) dan UI diverifikasi melalui `vite dev` + Playwright.
2. **Fase 5: Uji Khusus Windows (App Terpasang — NSIS/MSI, Start Menu, Uninstall, DPI 100–200%, Multi-monitor, SmartScreen, Admin/Non-Admin):**
   - **Alasan:** Sandbox agen tidak mengizinkan instalasi MSI/NSIS ke sistem, peluncuran WebView2 GUI, atau pengujian multi-monitor/DPI desktop. Perlu dijalankan oleh pemilik di desktop Windows biasa.
