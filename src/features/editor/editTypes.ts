export interface CropRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface CropParams {
  readonly rect: CropRect;
  readonly straightenDeg: number;
  readonly rotateQuarterTurns: number;
  readonly flipH: boolean;
  readonly flipV: boolean;
}

export interface LightParams {
  readonly exposure: number;
  readonly brightness: number;
  readonly contrast: number;
  readonly highlights: number;
  readonly shadows: number;
  readonly whites: number;
  readonly blacks: number;
}

export interface HslShift {
  readonly hue: number;
  readonly saturation: number;
  readonly luminance: number;
}

export interface CurvePoint {
  readonly x: number;
  readonly y: number;
}

export interface ToneCurveParams {
  readonly rgb: readonly CurvePoint[];
  readonly red: readonly CurvePoint[];
  readonly green: readonly CurvePoint[];
  readonly blue: readonly CurvePoint[];
}

export interface ColorParams {
  readonly saturation: number;
  readonly vibrance: number;
  readonly temperature: number;
  readonly tint: number;
  readonly hsl: readonly HslShift[];
  readonly toneCurve: ToneCurveParams;
}

export interface DetailParams {
  readonly clarity: number;
  readonly sharpen: number;
  readonly noiseReduction: number;
  readonly dehaze: number;
  readonly vignetteAmount: number;
  readonly vignetteMidpoint: number;
  readonly vignetteFeather: number;
  readonly grain: number;
}

export type FilterId =
  | "none"
  | "vivid"
  | "warm"
  | "cool"
  | "bw"
  | "highContrastBw"
  | "sepia"
  | "film"
  | "fade"
  | "noir"
  | "matte"
  | "goldenHour"
  | "arctic"
  | "emerald"
  | "vintage"
  | "cinema"
  | "pastel"
  | "dramatic";

export interface FilterParams {
  readonly id: FilterId;
  readonly intensity: number;
}

export type MarkupKind = "pen" | "highlighter" | "line" | "arrow" | "rect" | "ellipse" | "text";
export type MarkupTool = MarkupKind | "select" | "eraser";

export interface MarkupLayer {
  readonly id: string;
  readonly kind: MarkupKind;
  readonly color: string;
  readonly strokeWidth: number;
  readonly opacity: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly points: readonly CurvePoint[];
  readonly text?: string;
  readonly fontSize?: number;
}

export type RetouchKind = "redEye" | "spotHeal" | "clone";

export interface RetouchOp {
  readonly id: string;
  readonly kind: RetouchKind;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly sourceX?: number;
  readonly sourceY?: number;
}

export type ResampleMethod = "lanczos3" | "catmullRom" | "bilinear" | "nearest";

export interface ResizeParams {
  readonly enabled: boolean;
  readonly width: number;
  readonly height: number;
  readonly resample: ResampleMethod;
}

export type ExportFormat = "jpeg" | "png" | "webp";

export interface ExportOptions {
  readonly format: ExportFormat;
  readonly quality: number;
  readonly preserveExif: boolean;
}

export interface EditParams {
  readonly crop: CropParams;
  readonly light: LightParams;
  readonly color: ColorParams;
  readonly detail: DetailParams;
  readonly filter: FilterParams;
  readonly markup: readonly MarkupLayer[];
  readonly retouch: readonly RetouchOp[];
  readonly resize: ResizeParams;
}

export type EditorTab = "crop" | "adjust" | "filter" | "markup" | "retouch" | "resize";
export type AspectPreset = "free" | "original" | "1:1" | "4:3" | "3:2" | "16:9" | "9:16" | "custom";
export type CropGridMode = "thirds" | "golden" | "none";

export interface FilterPresetDef {
  readonly id: FilterId;
  readonly label: string;
}

export const FILTER_PRESETS: readonly FilterPresetDef[] = [
  { id: "none", label: "Asli" },
  { id: "vivid", label: "Vivid" },
  { id: "warm", label: "Hangat" },
  { id: "cool", label: "Sejuk" },
  { id: "bw", label: "Hitam Putih" },
  { id: "highContrastBw", label: "HP Kontras" },
  { id: "sepia", label: "Sepia" },
  { id: "film", label: "Film" },
  { id: "fade", label: "Fade" },
  { id: "noir", label: "Noir" },
  { id: "matte", label: "Matte" },
  { id: "goldenHour", label: "Golden Hour" },
  { id: "arctic", label: "Arktik" },
  { id: "emerald", label: "Zamrud" },
  { id: "vintage", label: "Vintage" },
  { id: "cinema", label: "Sinema" },
  { id: "pastel", label: "Pastel" },
  { id: "dramatic", label: "Dramatis" },
];

export const HSL_BAND_LABELS = [
  "Merah",
  "Oranye",
  "Kuning",
  "Hijau",
  "Toska",
  "Biru",
  "Ungu",
  "Magenta",
] as const;

export function createDefaultCrop(): CropParams {
  return {
    rect: { x: 0, y: 0, width: 1, height: 1 },
    straightenDeg: 0,
    rotateQuarterTurns: 0,
    flipH: false,
    flipV: false,
  };
}

export function createDefaultLight(): LightParams {
  return {
    exposure: 0,
    brightness: 0,
    contrast: 0,
    highlights: 0,
    shadows: 0,
    whites: 0,
    blacks: 0,
  };
}

export function createDefaultToneCurve(): ToneCurveParams {
  const id: readonly CurvePoint[] = [
    { x: 0, y: 0 },
    { x: 1, y: 1 },
  ];
  return { rgb: id, red: id, green: id, blue: id };
}

export function createDefaultColor(): ColorParams {
  return {
    saturation: 0,
    vibrance: 0,
    temperature: 0,
    tint: 0,
    hsl: Array.from({ length: 8 }, () => ({ hue: 0, saturation: 0, luminance: 0 })),
    toneCurve: createDefaultToneCurve(),
  };
}

export function createDefaultDetail(): DetailParams {
  return {
    clarity: 0,
    sharpen: 0,
    noiseReduction: 0,
    dehaze: 0,
    vignetteAmount: 0,
    vignetteMidpoint: 50,
    vignetteFeather: 50,
    grain: 0,
  };
}

export function createDefaultResize(width = 0, height = 0): ResizeParams {
  return {
    enabled: false,
    width,
    height,
    resample: "lanczos3",
  };
}

export function createDefaultEditParams(): EditParams {
  return {
    crop: createDefaultCrop(),
    light: createDefaultLight(),
    color: createDefaultColor(),
    detail: createDefaultDetail(),
    filter: { id: "none", intensity: 100 },
    markup: [],
    retouch: [],
    resize: createDefaultResize(),
  };
}
