import type { PhotoItem } from "./library";

export const IMAGE_EXTENSIONS = [
  "jpg",
  "jpeg",
  "jpe",
  "jfif",
  "png",
  "apng",
  "webp",
  "avif",
  "aviv",
  "gif",
  "svg",
  "bmp",
  "dib",
  "tif",
  "tiff",
  "ico",
  "tga",
  "qoi",
] as const;

export const VIDEO_EXTENSIONS = [
  "mp4",
  "m4v",
  "webm",
  "mkv",
  "mov",
  "avi",
  "wmv",
  "flv",
  "ogv",
  "3gp",
  "ts",
  "mts",
  "m2ts",
  "mpg",
  "mpeg",
] as const;

const VIDEO_EXT_SET = new Set<string>(VIDEO_EXTENSIONS);

export function isVideoExtension(ext: string): boolean {
  return VIDEO_EXT_SET.has(ext.trim().toLowerCase().replace(/^\./, ""));
}

export function isVideoItem(item: Pick<PhotoItem, "extension">): boolean {
  return isVideoExtension(item.extension);
}

export function makeVideoPosterDataUri(ext: string): string {
  const label = (ext || "VIDEO").toUpperCase();
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 240'><defs><linearGradient id='v' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#1A2438'/><stop offset='1' stop-color='#2B4162'/></linearGradient></defs><rect width='320' height='240' fill='url(#v)'/><circle cx='160' cy='110' r='34' fill='rgba(255,255,255,0.16)' stroke='rgba(255,255,255,0.65)' stroke-width='3'/><polygon points='150,94 182,110 150,126' fill='#FFFFFF'/><text x='160' y='182' text-anchor='middle' font-family='Segoe UI,Arial,sans-serif' font-size='18' font-weight='600' fill='rgba(255,255,255,0.85)'>${label}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
