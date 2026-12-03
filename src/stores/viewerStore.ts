import { create } from "zustand";
import type { PhotoDetail, PhotoItem } from "../lib/ipc/library";
import { libraryAdapter } from "../lib/ipc/libraryAdapter";
import { useSettingsStore } from "./settingsStore";

export type ZoomPreset = "fit" | "fill" | "100" | "200" | "custom";
export type SlideshowTransition = "fade" | "slide";

interface ViewerState {
  activePhotoId: number | null;
  detail: PhotoDetail | null;
  imageVersion: number;

  zoomMode: ZoomPreset;
  zoomScale: number;
  panX: number;
  panY: number;
  rotationDeg: number;
  flipH: boolean;
  flipV: boolean;

  infoOpen: boolean;
  filmstripOpen: boolean;
  distractionFree: boolean;
  fullscreen: boolean;

  slideshowPlaying: boolean;
  slideshowIntervalMs: number;
  slideshowTransition: SlideshowTransition;
  slideshowShuffle: boolean;
  slideshowLoop: boolean;

  openViewer: (photoId: number) => Promise<void>;
  closeViewer: () => void;
  loadDetail: (photoId: number) => Promise<void>;
  stepPhoto: (photos: readonly PhotoItem[], delta: number) => void;

  setZoom: (scale: number, panX?: number, panY?: number) => void;
  applyZoomPreset: (preset: Exclude<ZoomPreset, "custom">) => void;
  setPan: (panX: number, panY: number) => void;

  rotateCw: () => void;
  rotateCcw: () => void;
  toggleFlipH: () => void;
  toggleFlipV: () => void;
  resetTransforms: () => void;
  bumpImageVersion: () => void;

  toggleInfo: () => void;
  toggleFilmstrip: () => void;
  toggleDistractionFree: () => void;
  setFullscreen: (fs: boolean) => void;

  toggleSlideshow: () => void;
  setSlideshowPlaying: (playing: boolean) => void;
  setSlideshowIntervalMs: (ms: number) => void;
  setSlideshowTransition: (t: SlideshowTransition) => void;
  setSlideshowShuffle: (shuffle: boolean) => void;
  setSlideshowLoop: (loop: boolean) => void;

  updateRating: (rating: number) => Promise<void>;
  updateTags: (tags: readonly string[]) => Promise<void>;
}

export const useViewerStore = create<ViewerState>((set, get) => ({
  activePhotoId: null,
  detail: null,
  imageVersion: 0,

  zoomMode: "fit",
  zoomScale: 1,
  panX: 0,
  panY: 0,
  rotationDeg: 0,
  flipH: false,
  flipV: false,

  infoOpen: false,
  filmstripOpen: true,
  distractionFree: false,
  fullscreen: false,

  slideshowPlaying: false,
  slideshowIntervalMs: 3000,
  slideshowTransition: "fade",
  slideshowShuffle: false,
  slideshowLoop: true,

  openViewer: async (photoId) => {
    const { defaultViewerZoom, defaultSlideshowSec } = useSettingsStore.getState();
    set({
      activePhotoId: photoId,
      zoomMode: defaultViewerZoom,
      zoomScale: 1,
      panX: 0,
      panY: 0,
      rotationDeg: 0,
      flipH: false,
      flipV: false,
      slideshowPlaying: false,
      slideshowIntervalMs: defaultSlideshowSec * 1000,
    });
    await get().loadDetail(photoId);
  },

  closeViewer: () =>
    set({
      activePhotoId: null,
      detail: null,
      infoOpen: false,
      slideshowPlaying: false,
      distractionFree: false,
      fullscreen: false,
    }),

  loadDetail: async (photoId) => {
    try {
      const detail = await libraryAdapter.getPhotoDetail(photoId);
      if (get().activePhotoId === photoId) {
        set({ detail });
      }
    } catch {
      // Ignore transient load error if photo changed
    }
  },

  stepPhoto: (photos, delta) => {
    const currentId = get().activePhotoId;
    if (photos.length === 0 || currentId === null) return;
    const idx = photos.findIndex((p) => p.id === currentId);
    const cur = idx === -1 ? 0 : idx;

    let nextIdx: number;
    if (get().slideshowPlaying && get().slideshowShuffle && photos.length > 1) {
      nextIdx = (cur + 1 + Math.floor(Math.random() * (photos.length - 1))) % photos.length;
    } else if (get().slideshowLoop) {
      nextIdx = (cur + delta + photos.length) % photos.length;
    } else {
      const candidate = cur + delta;
      if (candidate < 0 || candidate >= photos.length) {
        set({ slideshowPlaying: false });
        return;
      }
      nextIdx = candidate;
    }

    const next = photos[nextIdx];
    if (!next) return;
    set({
      activePhotoId: next.id,
      zoomMode: "fit",
      zoomScale: 1,
      panX: 0,
      panY: 0,
      rotationDeg: 0,
      flipH: false,
      flipV: false,
    });
    void get().loadDetail(next.id);
  },

  setZoom: (zoomScale, panX, panY) =>
    set((s) => ({
      zoomMode: "custom",
      zoomScale: Math.min(8, Math.max(0.1, zoomScale)),
      panX: panX ?? s.panX,
      panY: panY ?? s.panY,
    })),

  applyZoomPreset: (preset) => {
    if (preset === "fit") {
      set({ zoomMode: "fit", zoomScale: 1, panX: 0, panY: 0 });
    } else if (preset === "fill") {
      set({ zoomMode: "fill", zoomScale: 1.35, panX: 0, panY: 0 });
    } else if (preset === "100") {
      set({ zoomMode: "100", zoomScale: 1, panX: 0, panY: 0 });
    } else {
      set({ zoomMode: "200", zoomScale: 2, panX: 0, panY: 0 });
    }
  },

  setPan: (panX, panY) => set({ panX, panY }),

  rotateCw: () => set((s) => ({ rotationDeg: (s.rotationDeg + 90) % 360 })),
  rotateCcw: () => set((s) => ({ rotationDeg: (s.rotationDeg + 270) % 360 })),
  toggleFlipH: () => set((s) => ({ flipH: !s.flipH })),
  toggleFlipV: () => set((s) => ({ flipV: !s.flipV })),
  resetTransforms: () => set({ rotationDeg: 0, flipH: false, flipV: false }),
  bumpImageVersion: () => set((s) => ({ imageVersion: s.imageVersion + 1 })),

  toggleInfo: () => set((s) => ({ infoOpen: !s.infoOpen })),
  toggleFilmstrip: () => set((s) => ({ filmstripOpen: !s.filmstripOpen })),
  toggleDistractionFree: () => set((s) => ({ distractionFree: !s.distractionFree })),
  setFullscreen: (fullscreen) => set({ fullscreen }),

  toggleSlideshow: () => set((s) => ({ slideshowPlaying: !s.slideshowPlaying })),
  setSlideshowPlaying: (slideshowPlaying) => set({ slideshowPlaying }),
  setSlideshowIntervalMs: (slideshowIntervalMs) => set({ slideshowIntervalMs }),
  setSlideshowTransition: (slideshowTransition) => set({ slideshowTransition }),
  setSlideshowShuffle: (slideshowShuffle) => set({ slideshowShuffle }),
  setSlideshowLoop: (slideshowLoop) => set({ slideshowLoop }),

  updateRating: async (rating) => {
    const id = get().activePhotoId;
    if (id === null) return;
    await libraryAdapter.setPhotoRating(id, rating);
    const cur = get().detail;
    if (cur && cur.id === id) {
      set({ detail: { ...cur, rating } });
    }
  },

  updateTags: async (tags) => {
    const id = get().activePhotoId;
    if (id === null) return;
    await libraryAdapter.setPhotoTags(id, tags);
    const cur = get().detail;
    if (cur && cur.id === id) {
      set({ detail: { ...cur, tags: [...tags] } });
    }
  },
}));
