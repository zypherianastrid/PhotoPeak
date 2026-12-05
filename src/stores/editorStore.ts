import { create } from "zustand";
import {
  autoEnhancePhoto,
  autoWhiteBalancePhoto,
  loadEditSidecar,
  revertPhotoEdits,
  saveEditSidecar,
} from "../lib/ipc/imaging";
import {
  createDefaultColor,
  createDefaultCrop,
  createDefaultDetail,
  createDefaultEditParams,
  createDefaultLight,
  createDefaultResize,
  type AspectPreset,
  type CropGridMode,
  type EditParams,
  type EditorTab,
  type MarkupTool,
  type RetouchKind,
} from "../features/editor/editTypes";

interface EditorState {
  editingPhotoId: number | null;
  present: EditParams;
  past: readonly EditParams[];
  future: readonly EditParams[];
  isDirty: boolean;

  activeTab: EditorTab;
  compareMode: boolean;
  holdPeekOriginal: boolean;
  splitRatio: number;
  zoomScale: number;
  panX: number;
  panY: number;

  cropAspect: AspectPreset;
  cropLockRatio: boolean;
  cropGrid: CropGridMode;
  customAspectW: number;
  customAspectH: number;

  markupTool: MarkupTool;
  markupColor: string;
  markupStrokeWidth: number;
  markupFontSize: number;
  markupOpacity: number;
  selectedMarkupId: string | null;

  retouchTool: RetouchKind;
  retouchRadius: number;
  cloneSource: { x: number; y: number } | null;

  isBatchingHistory: boolean;
  batchSnapshot: EditParams | null;

  openEditor: (photoId: number, initial?: EditParams) => void;
  closeEditor: () => void;
  setActiveTab: (tab: EditorTab) => void;
  setZoomScale: (scale: number) => void;
  setPan: (panX: number, panY: number) => void;
  resetViewTransform: () => void;
  toggleCompare: () => void;
  setHoldPeekOriginal: (peek: boolean) => void;
  setSplitRatio: (ratio: number) => void;
  setCropAspect: (aspect: AspectPreset) => void;
  setCropLockRatio: (lock: boolean) => void;
  setCropGrid: (grid: CropGridMode) => void;
  setCustomAspect: (w: number, h: number) => void;

  setMarkupTool: (tool: MarkupTool) => void;
  setMarkupColor: (color: string) => void;
  setMarkupStrokeWidth: (w: number) => void;
  setMarkupFontSize: (size: number) => void;
  setMarkupOpacity: (opacity: number) => void;
  setSelectedMarkupId: (id: string | null) => void;

  setRetouchTool: (tool: RetouchKind) => void;
  setRetouchRadius: (radius: number) => void;
  setCloneSource: (pt: { x: number; y: number } | null) => void;

  beginHistoryBatch: () => void;
  endHistoryBatch: () => void;
  commitParams: (updater: (prev: EditParams) => EditParams, pushHistory?: boolean) => void;
  undo: () => void;
  redo: () => void;
  resetSection: (
    section:
      "crop" | "light" | "color" | "detail" | "filter" | "markup" | "retouch" | "resize" | "all",
  ) => void;
  markSaved: () => void;
  persistSidecar: (photoId: number) => Promise<void>;
  clearSidecarAndMarkSaved: (photoId: number) => Promise<void>;
  revertToOriginal: (photoId: number) => Promise<void>;

  runAutoEnhance: (photoId: number, sourceImg?: HTMLImageElement | null) => Promise<void>;
  runAutoWhiteBalance: (photoId: number, sourceImg?: HTMLImageElement | null) => Promise<void>;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  editingPhotoId: null,
  present: createDefaultEditParams(),
  past: [],
  future: [],
  isDirty: false,

  activeTab: "adjust",
  compareMode: false,
  holdPeekOriginal: false,
  splitRatio: 0.5,
  zoomScale: 1,
  panX: 0,
  panY: 0,

  cropAspect: "free",
  cropLockRatio: false,
  cropGrid: "thirds",
  customAspectW: 16,
  customAspectH: 10,

  markupTool: "pen",
  markupColor: "#4C8DFF",
  markupStrokeWidth: 6,
  markupFontSize: 28,
  markupOpacity: 1,
  selectedMarkupId: null,

  retouchTool: "spotHeal",
  retouchRadius: 0.04,
  cloneSource: null,

  isBatchingHistory: false,
  batchSnapshot: null,

  openEditor: (photoId, initial) => {
    set({
      editingPhotoId: photoId,
      present: initial ?? createDefaultEditParams(),
      past: [],
      future: [],
      isDirty: false,
      activeTab: "adjust",
      compareMode: false,
      holdPeekOriginal: false,
      splitRatio: 0.5,
      zoomScale: 1,
      panX: 0,
      panY: 0,
      selectedMarkupId: null,
      cloneSource: null,
      isBatchingHistory: false,
      batchSnapshot: null,
    });
    if (!initial) {
      void loadEditSidecar(photoId).then((loaded) => {
        if (loaded && get().editingPhotoId === photoId && !get().isDirty) {
          set({ present: loaded });
        }
      });
    }
  },

  closeEditor: () =>
    set({
      editingPhotoId: null,
      past: [],
      future: [],
      isDirty: false,
      compareMode: false,
      holdPeekOriginal: false,
      panX: 0,
      panY: 0,
      selectedMarkupId: null,
      cloneSource: null,
      isBatchingHistory: false,
      batchSnapshot: null,
    }),

  setActiveTab: (activeTab) => set({ activeTab }),
  setZoomScale: (nextScale) => {
    const clamped = Math.min(4, Math.max(0.25, nextScale));
    set((s) => ({
      zoomScale: clamped,
      panX: clamped <= 1 ? 0 : s.panX,
      panY: clamped <= 1 ? 0 : s.panY,
    }));
  },
  setPan: (panX, panY) => set({ panX, panY }),
  resetViewTransform: () => set({ zoomScale: 1, panX: 0, panY: 0 }),
  toggleCompare: () => set((s) => ({ compareMode: !s.compareMode })),
  setHoldPeekOriginal: (holdPeekOriginal) => set({ holdPeekOriginal }),
  setSplitRatio: (splitRatio) => set({ splitRatio: Math.min(0.95, Math.max(0.05, splitRatio)) }),
  setCropAspect: (cropAspect) => set({ cropAspect }),
  setCropLockRatio: (cropLockRatio) => set({ cropLockRatio }),
  setCropGrid: (cropGrid) => set({ cropGrid }),
  setCustomAspect: (w, h) =>
    set({
      customAspectW: Math.max(1, Math.round(w)),
      customAspectH: Math.max(1, Math.round(h)),
    }),

  setMarkupTool: (markupTool) => set({ markupTool }),
  setMarkupColor: (markupColor) => set({ markupColor }),
  setMarkupStrokeWidth: (markupStrokeWidth) => set({ markupStrokeWidth }),
  setMarkupFontSize: (markupFontSize) => set({ markupFontSize }),
  setMarkupOpacity: (markupOpacity) =>
    set({ markupOpacity: Math.min(1, Math.max(0.1, markupOpacity)) }),
  setSelectedMarkupId: (selectedMarkupId) => set({ selectedMarkupId }),

  setRetouchTool: (retouchTool) => set({ retouchTool }),
  setRetouchRadius: (retouchRadius) => set({ retouchRadius }),
  setCloneSource: (cloneSource) => set({ cloneSource }),

  beginHistoryBatch: () =>
    set((s) => (s.isBatchingHistory ? s : { isBatchingHistory: true, batchSnapshot: s.present })),

  endHistoryBatch: () =>
    set((s) => {
      if (!s.isBatchingHistory) return s;
      const snap = s.batchSnapshot;
      if (snap && snap !== s.present) {
        return {
          isBatchingHistory: false,
          batchSnapshot: null,
          past: [...s.past.slice(-99), snap],
          future: [],
          isDirty: true,
        };
      }
      return { isBatchingHistory: false, batchSnapshot: null };
    }),

  commitParams: (updater, pushHistory = true) =>
    set((s) => {
      const next = updater(s.present);
      if (next === s.present) return s;
      if (s.isBatchingHistory) {
        return {
          present: next,
          isDirty: true,
        };
      }
      return {
        present: next,
        past: pushHistory ? [...s.past.slice(-99), s.present] : s.past,
        future: pushHistory ? [] : s.future,
        isDirty: true,
      };
    }),

  undo: () =>
    set((s) => {
      if (s.past.length === 0) return s;
      const previous = s.past[s.past.length - 1];
      if (!previous) return s;
      return {
        present: previous,
        past: s.past.slice(0, -1),
        future: [s.present, ...s.future],
        isDirty: s.past.length > 1,
        isBatchingHistory: false,
        batchSnapshot: null,
      };
    }),

  redo: () =>
    set((s) => {
      if (s.future.length === 0) return s;
      const next = s.future[0];
      if (!next) return s;
      return {
        present: next,
        past: [...s.past, s.present],
        future: s.future.slice(1),
        isDirty: true,
        isBatchingHistory: false,
        batchSnapshot: null,
      };
    }),

  resetSection: (section) =>
    get().commitParams((prev) => {
      if (section === "crop") return { ...prev, crop: createDefaultCrop() };
      if (section === "light") return { ...prev, light: createDefaultLight() };
      if (section === "color") return { ...prev, color: createDefaultColor() };
      if (section === "detail") return { ...prev, detail: createDefaultDetail() };
      if (section === "filter") return { ...prev, filter: { id: "none", intensity: 100 } };
      if (section === "markup") return { ...prev, markup: [] };
      if (section === "retouch") return { ...prev, retouch: [] };
      if (section === "resize") return { ...prev, resize: createDefaultResize() };
      return createDefaultEditParams();
    }),

  markSaved: () => set({ isDirty: false }),

  persistSidecar: async (photoId) => {
    await saveEditSidecar(photoId, get().present);
    set({ isDirty: false });
  },

  clearSidecarAndMarkSaved: async (photoId) => {
    await revertPhotoEdits(photoId);
    set({
      present: createDefaultEditParams(),
      past: [],
      future: [],
      isDirty: false,
      selectedMarkupId: null,
      cloneSource: null,
    });
  },

  revertToOriginal: async (photoId) => {
    await revertPhotoEdits(photoId);
    set({
      present: createDefaultEditParams(),
      past: [],
      future: [],
      isDirty: false,
      selectedMarkupId: null,
      cloneSource: null,
    });
  },

  runAutoEnhance: async (photoId, sourceImg) => {
    const light = await autoEnhancePhoto(photoId, sourceImg);
    get().commitParams((prev) => ({ ...prev, light }));
  },

  runAutoWhiteBalance: async (photoId, sourceImg) => {
    const wb = await autoWhiteBalancePhoto(photoId, sourceImg);
    get().commitParams((prev) => ({
      ...prev,
      color: { ...prev.color, temperature: wb.temperature, tint: wb.tint },
    }));
  },
}));
