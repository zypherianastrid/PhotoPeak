import { create } from "zustand";

export type ToastTone = "info" | "success" | "warning" | "danger";

export interface ToastItem {
  readonly id: string;
  readonly title: string;
  readonly message?: string;
  readonly tone: ToastTone;
  readonly durationMs: number;
}

interface ToastState {
  toasts: ToastItem[];
  push: (toast: Omit<ToastItem, "id" | "durationMs"> & { durationMs?: number }) => string;
  dismiss: (id: string) => void;
  clear: () => void;
}

let seq = 0;

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (toast) => {
    seq += 1;
    const id = `pp-toast-${seq}`;
    const item: ToastItem = {
      id,
      title: toast.title,
      tone: toast.tone,
      durationMs: toast.durationMs ?? 3600,
      ...(toast.message !== undefined ? { message: toast.message } : {}),
    };
    set((s) => ({ toasts: [...s.toasts.slice(-4), item] }));
    return id;
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  clear: () => set({ toasts: [] }),
}));
