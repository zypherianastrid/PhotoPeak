import { invoke } from "@tauri-apps/api/core";
import {
  open as nativeOpen,
  save as nativeSave,
  type OpenDialogOptions,
  type SaveDialogOptions,
} from "@tauri-apps/plugin-dialog";
import { isTauriRuntime } from "./window";

interface E2eConfig {
  enabled: boolean;
  fixturesDir: string;
  openFolderPath: string;
  saveFilePath: string;
  batchOutDir: string;
}

declare global {
  interface Window {
    __E2E_DIALOG_QUEUE__?: Array<string | string[] | null>;
  }
}

let cachedE2eConfig: E2eConfig | null = null;

async function getE2eConfig(): Promise<E2eConfig | null> {
  if (!isTauriRuntime()) return null;
  if (cachedE2eConfig !== null) return cachedE2eConfig;
  try {
    cachedE2eConfig = await invoke<E2eConfig>("get_e2e_config");
  } catch {
    cachedE2eConfig = {
      enabled: false,
      fixturesDir: "",
      openFolderPath: "",
      saveFilePath: "",
      batchOutDir: "",
    };
  }
  return cachedE2eConfig;
}

function popE2eOverride(): string | string[] | null | undefined {
  if (typeof window !== "undefined" && Array.isArray(window.__E2E_DIALOG_QUEUE__) && window.__E2E_DIALOG_QUEUE__.length > 0) {
    return window.__E2E_DIALOG_QUEUE__.shift();
  }
  return undefined;
}

export async function open(options?: OpenDialogOptions): Promise<string | string[] | null> {
  const cfg = await getE2eConfig();
  if (cfg?.enabled) {
    const override = popE2eOverride();
    if (override !== undefined) return override;
    if (options?.directory) {
      return options.title?.toLowerCase().includes("ekspor") ||
        options.title?.toLowerCase().includes("export") ||
        options.title?.toLowerCase().includes("salin") ||
        options.title?.toLowerCase().includes("pindah")
        ? cfg.batchOutDir
        : cfg.openFolderPath;
    }
    return cfg.openFolderPath;
  }
  return nativeOpen(options);
}

export async function save(options?: SaveDialogOptions): Promise<string | null> {
  const cfg = await getE2eConfig();
  if (cfg?.enabled) {
    const override = popE2eOverride();
    if (override !== undefined) {
      return Array.isArray(override) ? (override[0] ?? null) : override;
    }
    return options?.defaultPath
      ? `${cfg.fixturesDir}\\out\\${options.defaultPath.split(/[\\/]/).pop() ?? "saved.jpg"}`
      : cfg.saveFilePath;
  }
  return nativeSave(options);
}
