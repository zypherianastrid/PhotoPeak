export type Language = "id" | "en";

export interface TranslationDict {
  readonly nav: {
    readonly collection: string;
    readonly folders: string;
    readonly albums: string;
    readonly favorites: string;
    readonly showcase: string;
    readonly settings: string;
  };
  readonly gallery: {
    readonly searchPlaceholder: string;
    readonly addFolder: string;
    readonly selectedCount: string;
    readonly compare: string;
    readonly batchEdit: string;
    readonly favorite: string;
    readonly toAlbum: string;
    readonly copy: string;
    readonly move: string;
    readonly exportLabel: string;
    readonly batchRename: string;
    readonly deleteLabel: string;
    readonly scanPc: string;
    readonly scanPcCancel: string;
  };
  readonly settings: {
    readonly general: string;
    readonly appearance: string;
    readonly library: string;
    readonly shortcuts: string;
    readonly about: string;
    readonly theme: string;
    readonly themeHint: string;
    readonly themeLight: string;
    readonly themeDark: string;
    readonly themeSystem: string;
    readonly accent: string;
    readonly accentHint: string;
    readonly mica: string;
    readonly micaHint: string;
    readonly smoothAnim: string;
    readonly smoothAnimHint: string;
    readonly language: string;
    readonly languageHint: string;
    readonly clearCache: string;
    readonly defaultZoom: string;
    readonly defaultSlideshow: string;
    readonly resetDefaults: string;
  };
}

export const TRANSLATIONS: Record<Language, TranslationDict> = {
  id: {
    nav: {
      collection: "Koleksi",
      folders: "Folder",
      albums: "Album",
      favorites: "Favorit",
      showcase: "Komponen UI",
      settings: "Pengaturan",
    },
    gallery: {
      searchPlaceholder: "Cari foto, tanggal, kamera",
      addFolder: "Tambah folder",
      selectedCount: "dipilih",
      compare: "Bandingkan",
      batchEdit: "Edit massal",
      favorite: "Favorit",
      toAlbum: "Ke Album",
      copy: "Salin",
      move: "Pindah",
      exportLabel: "Ekspor",
      batchRename: "Rename massal",
      deleteLabel: "Hapus",
      scanPc: "Semua Foto PC",
      scanPcCancel: "Batalkan",
    },
    settings: {
      general: "Umum",
      appearance: "Tampilan",
      library: "Pustaka",
      shortcuts: "Pintasan",
      about: "Tentang",
      theme: "Tema",
      themeHint: "Ikuti Windows atau pilih sendiri",
      themeLight: "Terang",
      themeDark: "Gelap",
      themeSystem: "Sistem",
      accent: "Warna aksen",
      accentHint: "Dipakai pada tombol dan seleksi",
      mica: "Efek Mica",
      micaHint: "Latar sidebar dan toolbar tembus pandang",
      smoothAnim: "Animasi halus",
      smoothAnimHint: "Transisi lembut pada setiap interaksi",
      language: "Bahasa",
      languageHint: "Bahasa antarmuka",
      clearCache: "Bersihkan cache",
      defaultZoom: "Zoom awal Viewer",
      defaultSlideshow: "Interval slideshow default",
      resetDefaults: "Atur ulang default",
    },
  },
  en: {
    nav: {
      collection: "Collection",
      folders: "Folders",
      albums: "Albums",
      favorites: "Favorites",
      showcase: "UI Components",
      settings: "Settings",
    },
    gallery: {
      searchPlaceholder: "Search photos, date, camera",
      addFolder: "Add folder",
      selectedCount: "selected",
      compare: "Compare",
      batchEdit: "Batch edit",
      favorite: "Favorite",
      toAlbum: "Add to Album",
      copy: "Copy",
      move: "Move",
      exportLabel: "Export",
      batchRename: "Batch rename",
      deleteLabel: "Delete",
      scanPc: "Scan All PC Photos",
      scanPcCancel: "Cancel",
    },
    settings: {
      general: "General",
      appearance: "Appearance",
      library: "Library",
      shortcuts: "Shortcuts",
      about: "About",
      theme: "Theme",
      themeHint: "Follow Windows or pick manually",
      themeLight: "Light",
      themeDark: "Dark",
      themeSystem: "System",
      accent: "Accent color",
      accentHint: "Used on buttons and selections",
      mica: "Mica effect",
      micaHint: "Translucent sidebar and toolbar backdrop",
      smoothAnim: "Smooth animations",
      smoothAnimHint: "Gentle transitions on every interaction",
      language: "Language",
      languageHint: "Interface language",
      clearCache: "Clear cache",
      defaultZoom: "Default Viewer zoom",
      defaultSlideshow: "Default slideshow interval",
      resetDefaults: "Reset defaults",
    },
  },
};
