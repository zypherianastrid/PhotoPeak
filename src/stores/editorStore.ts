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

  cropAspect: AspectPreset;
  cropLockRatio: boolean;
  cropGrid: CropGridMode;

  markupTool: MarkupTool;
  markupColor: string;
  markupStrokeWidth: number;
  markupFontSize: number;
  selectedMarkupId: string | null;

  retouchTool: RetouchKind;
  retouchRadius: number;
  cloneSource: { x: number; y: number } | null;

  openEditor: (photoId: number, initial?: EditParams) => void;
  closeEditor: () => void;
  setActiveTab: (tab: EditorTab) => void;
  setZoomScale: (scale: number) => void;
  toggleCompare: () => void;
  setHoldPeekOriginal: (peek: boolean) => void;
  setSplitRatio: (ratio: number) => void;
  setCropAspect: (aspect: AspectPreset) => void;
  setCropLockRatio: (lock: boolean) => void;
  setCropGrid: (grid: CropGridMode) => void;

  setMarkupTool: (tool: MarkupTool) => void;
  setMarkupColor: (color: string) => void;
  setMarkupStrokeWidth: (w: number) => void;
  setMarkupFontSize: (size: number) => void;
  setSelectedMarkupId: (id: string | null) => void;

  setRetouchTool: (tool: RetouchKind) => void;
  setRetouchRadius: (radius: number) => void;
  setCloneSource: (pt: { x: number; y: number } | null) => void;

  commitParams: (updater: (prev: EditParams) => EditParams, pushHistory?: boolean) => void;
  undo: () => void;
  redo: () => void;
  resetSection: (
    section:
      "crop" | "light" | "color" | "detail" | "filter" | "markup" | "retouch" | "resize" | "all",
  ) => void;
  markSaved: () => void;
  persistSidecar: (photoId: number) => Promise<void>;
  revertToOriginal: (photoId: number) => Promise<void>;

  runAutoEnhance: (photoId: number) => Promise<void>;
  runAutoWhiteBalance: (photoId: number) => Promise<void>;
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

  cropAspect: "free",
  cropLockRatio: false,
  cropGrid: "thirds",

  markupTool: "pen",
  markupColor: "#4C8DFF",
  markupStrokeWidth: 6,
  markupFontSize: 28,
  selectedMarkupId: null,

  retouchTool: "spotHeal",
  retouchRadius: 0.04,
  cloneSource: null,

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
      selectedMarkupId: null,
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
      selectedMarkupId: null,
    }),

  setActiveTab: (activeTab) => set({ activeTab }),
  setZoomScale: (zoomScale) => set({ zoomScale: Math.min(4, Math.max(0.25, zoomScale)) }),
  toggleCompare: () => set((s) => ({ compareMode: !s.compareMode })),
  setHoldPeekOriginal: (holdPeekOriginal) => set({ holdPeekOriginal }),
  setSplitRatio: (splitRatio) => set({ splitRatio: Math.min(0.95, Math.max(0.05, splitRatio)) }),
  setCropAspect: (cropAspect) => set({ cropAspect }),
  setCropLockRatio: (cropLockRatio) => set({ cropLockRatio }),
  setCropGrid: (cropGrid) => set({ cropGrid }),

  setMarkupTool: (markupTool) => set({ markupTool }),
  setMarkupColor: (markupColor) => set({ markupColor }),
  setMarkupStrokeWidth: (markupStrokeWidth) => set({ markupStrokeWidth }),
  setMarkupFontSize: (markupFontSize) => set({ markupFontSize }),
  setSelectedMarkupId: (selectedMarkupId) => set({ selectedMarkupId }),

  setRetouchTool: (retouchTool) => set({ retouchTool }),
  setRetouchRadius: (retouchRadius) => set({ retouchRadius }),
  setCloneSource: (cloneSource) => set({ cloneSource }),

  commitParams: (updater, pushHistory = true) =>
    set((s) => {
      const next = updater(s.present);
      if (next === s.present) return s;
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

  revertToOriginal: async (photoId) => {
    await revertPhotoEdits(photoId);
    set({
      present: createDefaultEditParams(),
      past: [],
      future: [],
      isDirty: false,
      selectedMarkupId: null,
    });
  },

  runAutoEnhance: async (photoId) => {
    const light = await autoEnhancePhoto(photoId);
    get().commitParams((prev) => ({ ...prev, light }));
  },

  runAutoWhiteBalance: async (photoId) => {
    const wb = await autoWhiteBalancePhoto(photoId);
    get().commitParams((prev) => ({
      ...prev,
      color: { ...prev.color, temperature: wb.temperature, tint: wb.tint },
    }));
  },
}));
