import { invoke } from "@tauri-apps/api/core";
import type { EditParams, ExportOptions, LightParams } from "../../features/editor/editTypes";
import { isTauriRuntime } from "./window";

export interface AutoWhiteBalanceResult {
  readonly temperature: number;
  readonly tint: number;
}

const mockSidecars = new Map<number, EditParams>();

function sampleImagePixels128(sourceImg: HTMLImageElement): Uint8ClampedArray | null {
  if (sourceImg.naturalWidth === 0 || sourceImg.naturalHeight === 0) return null;
  const maxEdge = 128;
  const scale = Math.min(1, maxEdge / Math.max(sourceImg.naturalWidth, sourceImg.naturalHeight));
  const w = Math.max(1, Math.round(sourceImg.naturalWidth * scale));
  const h = Math.max(1, Math.round(sourceImg.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(sourceImg, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}

export function computeCanvasAutoEnhance(sourceImg?: HTMLImageElement | null): LightParams {
  const data = sourceImg ? sampleImagePixels128(sourceImg) : null;
  if (!data || data.length < 4) {
    return {
      exposure: 0.3,
      brightness: 8,
      contrast: 12,
      highlights: -14,
      shadows: 16,
      whites: 6,
      blacks: -4,
    };
  }
  let sumLum = 0;
  let minLum = 1;
  let maxLum = 0;
  const count = Math.max(1, data.length / 4);
  for (let i = 0; i < data.length; i += 4) {
    const lum =
      (0.299 * (data[i] ?? 0) + 0.587 * (data[i + 1] ?? 0) + 0.114 * (data[i + 2] ?? 0)) / 255;
    sumLum += lum;
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }
  const avg = sumLum / count;
  const exposure = Math.min(0.8, Math.max(-0.8, (0.5 - avg) * 1.4));
  const span = Math.max(0.1, maxLum - minLum);
  const contrast = Math.min(28, Math.max(0, (0.85 - span) * 45));
  const shadows = avg < 0.42 ? 18 : 8;
  const highlights = maxLum > 0.92 ? -15 : 0;
  return {
    exposure: Math.round(exposure * 10) / 10,
    brightness: Math.round(exposure * 12),
    contrast: Math.round(contrast),
    highlights,
    shadows,
    whites: 6,
    blacks: -4,
  };
}

export function computeCanvasAutoWhiteBalance(
  sourceImg?: HTMLImageElement | null,
): AutoWhiteBalanceResult {
  const data = sourceImg ? sampleImagePixels128(sourceImg) : null;
  if (!data || data.length < 4) {
    return { temperature: 6, tint: -2 };
  }
  let sr = 0;
  let sg = 0;
  let sb = 0;
  const count = Math.max(1, data.length / 4);
  for (let i = 0; i < data.length; i += 4) {
    sr += data[i] ?? 0;
    sg += data[i + 1] ?? 0;
    sb += data[i + 2] ?? 0;
  }
  const avgR = Math.max(1, sr / count);
  const avgG = Math.max(1, sg / count);
  const avgB = Math.max(1, sb / count);
  const gray = (avgR + avgG + avgB) / 3;
  const temp = (gray / avgR - gray / avgB) * 45;
  const tint = ((gray - avgG) / 255) * 90;
  return {
    temperature: Math.round(Math.min(60, Math.max(-60, temp))),
    tint: Math.round(Math.min(60, Math.max(-60, tint))),
  };
}

export async function autoEnhancePhoto(
  photoId: number,
  sourceImg?: HTMLImageElement | null,
): Promise<LightParams> {
  if (isTauriRuntime()) {
    return invoke<LightParams>("auto_enhance_photo", { photoId });
  }
  return computeCanvasAutoEnhance(sourceImg);
}

export async function autoWhiteBalancePhoto(
  photoId: number,
  sourceImg?: HTMLImageElement | null,
): Promise<AutoWhiteBalanceResult> {
  if (isTauriRuntime()) {
    return invoke<AutoWhiteBalanceResult>("auto_white_balance_photo", { photoId });
  }
  return computeCanvasAutoWhiteBalance(sourceImg);
}

export async function renderEditedPhoto(
  photoId: number,
  params: EditParams,
  destPath: string,
  options?: ExportOptions,
): Promise<void> {
  if (isTauriRuntime()) {
    await invoke("render_edited_photo", {
      photoId,
      params,
      destPath,
      options: options ?? null,
    });
  }
}

export async function loadEditSidecar(photoId: number): Promise<EditParams | null> {
  if (isTauriRuntime()) {
    return invoke<EditParams | null>("load_edit_sidecar", { photoId });
  }
  return mockSidecars.get(photoId) ?? null;
}

export async function saveEditSidecar(photoId: number, params: EditParams): Promise<void> {
  if (isTauriRuntime()) {
    await invoke("save_edit_sidecar", { photoId, params });
    return;
  }
  mockSidecars.set(photoId, params);
}

export async function revertPhotoEdits(photoId: number): Promise<void> {
  if (isTauriRuntime()) {
    await invoke("revert_photo_edits", { photoId });
    return;
  }
  mockSidecars.delete(photoId);
}

export async function batchExportEdited(
  photoIds: readonly number[],
  params: EditParams,
  destDir: string,
  options: ExportOptions,
): Promise<number> {
  if (isTauriRuntime()) {
    return invoke<number>("batch_export_edited", {
      photoIds,
      params,
      destDir,
      options,
    });
  }
  return photoIds.length;
}
