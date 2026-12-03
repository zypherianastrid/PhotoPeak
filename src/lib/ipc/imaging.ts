import { invoke } from "@tauri-apps/api/core";
import type { EditParams, ExportOptions, LightParams } from "../../features/editor/editTypes";
import { isTauriRuntime } from "./window";

export interface AutoWhiteBalanceResult {
  readonly temperature: number;
  readonly tint: number;
}

const mockSidecars = new Map<number, EditParams>();

export async function autoEnhancePhoto(photoId: number): Promise<LightParams> {
  if (isTauriRuntime()) {
    return invoke<LightParams>("auto_enhance_photo", { photoId });
  }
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

export async function autoWhiteBalancePhoto(photoId: number): Promise<AutoWhiteBalanceResult> {
  if (isTauriRuntime()) {
    return invoke<AutoWhiteBalanceResult>("auto_white_balance_photo", { photoId });
  }
  return { temperature: 6, tint: -2 };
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
