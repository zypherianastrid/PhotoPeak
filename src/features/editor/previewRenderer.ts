import type {
  CurvePoint,
  EditParams,
  FilterId,
  HslShift,
  MarkupLayer,
  RetouchOp,
} from "./editTypes";

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Evaluates a monotone cubic Hermite (Fritsch-Carlson) spline at x in [0, 1]
 * so Tone Curve edits render smoothly without linear kinks or overshoot.
 */
export function evaluateMonotoneCurve(sorted: readonly CurvePoint[], x: number): number {
  const n = sorted.length;
  if (n === 0) return clamp01(x);
  if (n === 1) return clamp01(sorted[0]?.y ?? x);
  const first = sorted[0];
  const last = sorted[n - 1];
  if (!first || !last) return clamp01(x);
  if (x <= first.x) return clamp01(first.y);
  if (x >= last.x) return clamp01(last.y);

  if (n === 2) {
    const t = (x - first.x) / Math.max(1e-5, last.x - first.x);
    return clamp01(first.y + t * (last.y - first.y));
  }

  const dx: number[] = [];
  const dy: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = sorted[i];
    const p1 = sorted[i + 1];
    if (!p0 || !p1) continue;
    const h = Math.max(1e-5, p1.x - p0.x);
    dx.push(h);
    dy.push(p1.y - p0.y);
    slope.push((p1.y - p0.y) / h);
  }

  const tangents = new Float32Array(n);
  tangents[0] = slope[0] ?? 0;
  tangents[n - 1] = slope[n - 2] ?? 0;
  for (let i = 1; i < n - 1; i++) {
    const s0 = slope[i - 1] ?? 0;
    const s1 = slope[i] ?? 0;
    if (s0 * s1 <= 0) {
      tangents[i] = 0;
    } else {
      const h0 = dx[i - 1] ?? 1;
      const h1 = dx[i] ?? 1;
      const w1 = 2 * h1 + h0;
      const w2 = h1 + 2 * h0;
      tangents[i] = (w1 + w2) / (w1 / s0 + w2 / s1);
    }
  }

  for (let i = 0; i < n - 1; i++) {
    const p0 = sorted[i];
    const p1 = sorted[i + 1];
    if (p0 && p1 && x >= p0.x && x <= p1.x) {
      const h = dx[i] ?? 1;
      const t = (x - p0.x) / h;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      const val =
        h00 * p0.y + h10 * h * (tangents[i] ?? 0) + h01 * p1.y + h11 * h * (tangents[i + 1] ?? 0);
      return clamp01(val);
    }
  }
  return clamp01(x);
}

function buildCurveLut(points: readonly CurvePoint[]): Float32Array {
  const lut = new Float32Array(256);
  if (points.length < 2) {
    for (let i = 0; i < 256; i++) lut[i] = i / 255;
    return lut;
  }
  const sorted = [...points].sort((a, b) => a.x - b.x);
  for (let i = 0; i < 256; i++) {
    lut[i] = evaluateMonotoneCurve(sorted, i / 255);
  }
  return lut;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) * 0.5;
  const d = max - min;
  if (d < 1e-5) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hue2rgb(p: number, q: number, tInput: number): number {
  let t = tInput;
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 0.5) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s < 1e-5) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue2rgb(p, q, h + 1 / 3), hue2rgb(p, q, h), hue2rgb(p, q, h - 1 / 3)];
}

const HSL_CENTERS = [0, 30, 60, 120, 180, 225, 275, 320] as const;

function applyHslBands(
  r: number,
  g: number,
  b: number,
  bands: readonly HslShift[],
  hasActiveHsl: boolean,
): [number, number, number] {
  if (!hasActiveHsl) return [r, g, b];
  const [h0, s0, l0] = rgbToHsl(r, g, b);
  if (s0 < 0.02) return [r, g, b];
  let h = h0;
  let s = s0;
  let l = l0;
  const deg = h * 360;
  for (let i = 0; i < 8; i++) {
    const center = HSL_CENTERS[i] ?? 0;
    const shift = bands[i];
    if (!shift) continue;
    let dist = Math.abs(deg - center);
    if (dist > 180) dist = 360 - dist;
    const weight = Math.max(0, 1 - dist / 45);
    if (weight > 0) {
      h = (((h + (shift.hue / 360) * weight) % 1) + 1) % 1;
      s = clamp01(s + (shift.saturation / 100) * weight);
      l = clamp01(l + (shift.luminance / 200) * weight);
    }
  }
  return hslToRgb(h, s, l);
}

export function applyFilterColor(
  r: number,
  g: number,
  b: number,
  id: FilterId,
  amount: number,
): [number, number, number] {
  if (id === "none" || amount <= 0.001) return [r, g, b];
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  let fr = r;
  let fg = g;
  let fb = b;

  switch (id) {
    case "vivid":
      fr = clamp01((r - lum) * 1.35 + lum + 0.02);
      fg = clamp01((g - lum) * 1.35 + lum + 0.02);
      fb = clamp01((b - lum) * 1.35 + lum + 0.02);
      break;
    case "warm":
      fr = clamp01(r * 1.09 + 0.02);
      fg = clamp01(g * 1.02);
      fb = clamp01(b * 0.9);
      break;
    case "cool":
      fr = clamp01(r * 0.9);
      fg = clamp01(g * 1.01);
      fb = clamp01(b * 1.1 + 0.02);
      break;
    case "bw":
      fr = fg = fb = lum;
      break;
    case "highContrastBw": {
      const c = clamp01((lum - 0.5) * 1.45 + 0.5);
      fr = fg = fb = c;
      break;
    }
    case "sepia":
      fr = clamp01(0.393 * r + 0.769 * g + 0.189 * b);
      fg = clamp01(0.349 * r + 0.686 * g + 0.168 * b);
      fb = clamp01(0.272 * r + 0.534 * g + 0.131 * b);
      break;
    case "film":
      fr = clamp01(r * 1.04 + 0.03);
      fg = clamp01(g * 1.01 + 0.02);
      fb = clamp01(b * 0.94 + 0.04);
      break;
    case "fade":
      fr = clamp01(r * 0.84 + 0.1);
      fg = clamp01(g * 0.84 + 0.1);
      fb = clamp01(b * 0.86 + 0.12);
      break;
    case "noir": {
      const c = clamp01((lum - 0.5) * 1.65 + 0.45);
      fr = fg = fb = c;
      break;
    }
    case "matte":
      fr = clamp01(r * 0.88 + 0.07);
      fg = clamp01(g * 0.87 + 0.07);
      fb = clamp01(b * 0.84 + 0.06);
      break;
    case "goldenHour":
      fr = clamp01(r * 1.14 + 0.04);
      fg = clamp01(g * 1.05 + 0.01);
      fb = clamp01(b * 0.82);
      break;
    case "arctic":
      fr = clamp01(r * 0.86);
      fg = clamp01(g * 0.98 + 0.02);
      fb = clamp01(b * 1.16 + 0.03);
      break;
    case "emerald":
      fr = clamp01(r * 0.9);
      fg = clamp01(g * 1.08 + 0.02);
      fb = clamp01(b * 0.95);
      break;
    case "vintage":
      fr = clamp01(r * 1.04 + 0.05);
      fg = clamp01(g * 0.96 + 0.03);
      fb = clamp01(b * 0.82 + 0.05);
      break;
    case "cinema":
      fr = clamp01(r * 0.94 + lum * 0.08);
      fg = clamp01(g * 1.01);
      fb = clamp01(b * 1.08 - lum * 0.05);
      break;
    case "pastel":
      fr = clamp01((r + 0.25) * 0.82);
      fg = clamp01((g + 0.25) * 0.82);
      fb = clamp01((b + 0.27) * 0.82);
      break;
    case "dramatic":
      fr = clamp01(((r - 0.5) * 1.28 + 0.5) * 0.9 + lum * 0.1);
      fg = clamp01(((g - 0.5) * 1.28 + 0.5) * 0.9 + lum * 0.1);
      fb = clamp01(((b - 0.5) * 1.28 + 0.5) * 0.9 + lum * 0.1);
      break;
    default:
      break;
  }

  return [r + (fr - r) * amount, g + (fg - g) * amount, b + (fb - b) * amount];
}

export function processImageDataInPlace(imageData: ImageData, params: EditParams): void {
  const { data, width, height } = imageData;
  const lutRgb = buildCurveLut(params.color.toneCurve.rgb);
  const lutR = buildCurveLut(params.color.toneCurve.red);
  const lutG = buildCurveLut(params.color.toneCurve.green);
  const lutB = buildCurveLut(params.color.toneCurve.blue);

  const expMult = Math.pow(2, params.light.exposure);
  const brightOff = params.light.brightness / 250;
  const contrastF = 1 + params.light.contrast / 100;
  const hl = params.light.highlights / 100;
  const sh = params.light.shadows / 100;
  const wh = params.light.whites / 150;
  const bl = params.light.blacks / 150;
  const dehaze = params.detail.dehaze / 100;

  const temp = (params.color.temperature / 100) * 0.16;
  const tint = (params.color.tint / 100) * 0.12;
  const sat = 1 + params.color.saturation / 100;
  const vib = params.color.vibrance / 100;
  const filterAmt = clamp01(params.filter.intensity / 100);

  const hasActiveHsl = params.color.hsl.some(
    (b) => Math.abs(b.hue) > 0.01 || Math.abs(b.saturation) > 0.01 || Math.abs(b.luminance) > 0.01,
  );

  const vigAmt = params.detail.vignetteAmount / 100;
  const vigMid = Math.min(0.95, Math.max(0.05, params.detail.vignetteMidpoint / 100));
  const vigFeather = Math.min(1, Math.max(0.05, params.detail.vignetteFeather / 100));
  const grainAmt = clamp01(params.detail.grain / 100) * 0.14;

  const halfW = Math.max(1, width * 0.5);
  const halfH = Math.max(1, height * 0.5);

  for (let y = 0; y < height; y++) {
    const ny = (y - halfH) / halfH;
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      let r = (data[idx] ?? 0) / 255;
      let g = (data[idx + 1] ?? 0) / 255;
      let b = (data[idx + 2] ?? 0) / 255;

      r = clamp01(r * expMult + brightOff + temp + tint * 0.5);
      g = clamp01(g * expMult + brightOff - tint);
      b = clamp01(b * expMult + brightOff - temp + tint * 0.5);

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const shadowW = (1 - lum) * (1 - lum);
      const highW = lum * lum;
      const toneDelta = sh * 0.35 * shadowW + hl * 0.35 * highW + wh * highW - bl * shadowW;
      r = clamp01(r + toneDelta);
      g = clamp01(g + toneDelta);
      b = clamp01(b + toneDelta);

      const cf = contrastF + dehaze * 0.25;
      const dOff = -dehaze * 0.04;
      r = clamp01((r - 0.5) * cf + 0.5 + dOff);
      g = clamp01((g - 0.5) * cf + 0.5 + dOff);
      b = clamp01((b - 0.5) * cf + 0.5 + dOff);

      const l2 = 0.299 * r + 0.587 * g + 0.114 * b;
      const curSat = Math.max(r, g, b) - Math.min(r, g, b);
      const totalSat = Math.max(0, sat * (1 + vib * (1 - curSat)));
      r = clamp01(l2 + (r - l2) * totalSat);
      g = clamp01(l2 + (g - l2) * totalSat);
      b = clamp01(l2 + (b - l2) * totalSat);

      [r, g, b] = applyHslBands(r, g, b, params.color.hsl, hasActiveHsl);

      const r1 = lutR[Math.round(r * 255)] ?? r;
      const g1 = lutG[Math.round(g * 255)] ?? g;
      const b1 = lutB[Math.round(b * 255)] ?? b;
      r = lutRgb[Math.round(r1 * 255)] ?? r1;
      g = lutRgb[Math.round(g1 * 255)] ?? g1;
      b = lutRgb[Math.round(b1 * 255)] ?? b1;

      [r, g, b] = applyFilterColor(r, g, b, params.filter.id, filterAmt);

      if (Math.abs(vigAmt) > 0.005) {
        const nx = (x - halfW) / halfW;
        const dist = Math.sqrt(nx * nx + ny * ny) / Math.SQRT2;
        const t = clamp01((dist - vigMid) / vigFeather);
        const smooth = t * t * (3 - 2 * t);
        const factor = 1 + vigAmt * smooth;
        r = clamp01(r * factor);
        g = clamp01(g * factor);
        b = clamp01(b * factor);
      }

      if (grainAmt > 0.001) {
        const seed = ((x * 374761393) ^ (y * 668265263)) >>> 0;
        const noise = ((seed * 1274126177) & 0xffff) / 65535 - 0.5;
        const delta = noise * grainAmt;
        r = clamp01(r + delta);
        g = clamp01(g + delta);
        b = clamp01(b + delta);
      }

      data[idx] = Math.round(r * 255);
      data[idx + 1] = Math.round(g * 255);
      data[idx + 2] = Math.round(b * 255);
    }
  }

  applySpatialDetailInPlace(
    imageData,
    params.detail.clarity,
    params.detail.sharpen,
    params.detail.noiseReduction,
  );
}

function boxBlurSeparable(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  radius: number,
): Uint8ClampedArray {
  const len = w * h * 4;
  const horiz = new Uint8ClampedArray(len);
  const out = new Uint8ClampedArray(len);
  const stride = w * 4;

  for (let y = 0; y < h; y++) {
    const rowOff = y * stride;
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      const cnt = x1 - x0 + 1;
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let nx = x0; nx <= x1; nx++) {
        const o = rowOff + nx * 4;
        sr += src[o] ?? 0;
        sg += src[o + 1] ?? 0;
        sb += src[o + 2] ?? 0;
      }
      const o = rowOff + x * 4;
      horiz[o] = Math.round(sr / cnt);
      horiz[o + 1] = Math.round(sg / cnt);
      horiz[o + 2] = Math.round(sb / cnt);
      horiz[o + 3] = src[o + 3] ?? 255;
    }
  }

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h - 1, y + radius);
    const cnt = y1 - y0 + 1;
    for (let x = 0; x < w; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let ny = y0; ny <= y1; ny++) {
        const o = ny * stride + x * 4;
        sr += horiz[o] ?? 0;
        sg += horiz[o + 1] ?? 0;
        sb += horiz[o + 2] ?? 0;
      }
      const o = y * stride + x * 4;
      out[o] = Math.round(sr / cnt);
      out[o + 1] = Math.round(sg / cnt);
      out[o + 2] = Math.round(sb / cnt);
      out[o + 3] = horiz[o + 3] ?? 255;
    }
  }

  return out;
}

export function applySpatialDetailInPlace(
  imageData: ImageData,
  clarity: number,
  sharpen: number,
  noiseReduction: number,
): void {
  if (Math.abs(clarity) < 0.5 && Math.abs(sharpen) < 0.5 && Math.abs(noiseReduction) < 0.5) {
    return;
  }
  const { data, width: w, height: h } = imageData;
  if (w < 3 || h < 3) return;
  const stride = w * 4;

  // 1. Edge-preserving noise reduction
  if (noiseReduction >= 0.5) {
    const orig = new Uint8ClampedArray(data);
    const nrAmt = Math.min(0.9, Math.max(0, noiseReduction / 100));
    const sigmaSq = 324 + noiseReduction * 6;
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - 1);
      const y1 = Math.min(h - 1, y + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - 1);
        const x1 = Math.min(w - 1, x + 1);
        const cOff = y * stride + x * 4;
        const cr = orig[cOff] ?? 0;
        const cg = orig[cOff + 1] ?? 0;
        const cb = orig[cOff + 2] ?? 0;
        let wr = 0;
        let wg = 0;
        let wb = 0;
        let wsum = 0;
        for (let ny = y0; ny <= y1; ny++) {
          for (let nx = x0; nx <= x1; nx++) {
            const nOff = ny * stride + nx * 4;
            const nrv = orig[nOff] ?? 0;
            const ngv = orig[nOff + 1] ?? 0;
            const nbv = orig[nOff + 2] ?? 0;
            const dr = nrv - cr;
            const dg = ngv - cg;
            const db = nbv - cb;
            const weight = 1 / (1 + (dr * dr + dg * dg + db * db) / sigmaSq);
            wr += nrv * weight;
            wg += ngv * weight;
            wb += nbv * weight;
            wsum += weight;
          }
        }
        const inv = 1 / Math.max(1e-5, wsum);
        data[cOff] = Math.min(255, Math.max(0, Math.round(cr * (1 - nrAmt) + wr * inv * nrAmt)));
        data[cOff + 1] = Math.min(
          255,
          Math.max(0, Math.round(cg * (1 - nrAmt) + wg * inv * nrAmt)),
        );
        data[cOff + 2] = Math.min(
          255,
          Math.max(0, Math.round(cb * (1 - nrAmt) + wb * inv * nrAmt)),
        );
      }
    }
  }

  // 2. Clarity (large-radius midtone local contrast)
  if (Math.abs(clarity) >= 0.5) {
    const orig = new Uint8ClampedArray(data);
    const radius = Math.min(6, Math.max(2, Math.round(Math.max(w, h) / 320)));
    const blurred = boxBlurSeparable(orig, w, h, radius);
    const clarityAmt = (clarity / 100) * 0.75;
    for (let i = 0; i < data.length; i += 4) {
      const r = (orig[i] ?? 0) / 255;
      const g = (orig[i + 1] ?? 0) / 255;
      const b = (orig[i + 2] ?? 0) / 255;
      const lum = clamp01(0.299 * r + 0.587 * g + 0.114 * b);
      const midtoneW = Math.max(0.2, 4 * lum * (1 - lum));
      const gain = clarityAmt * midtoneW;
      for (let c = 0; c < 3; c++) {
        const v = orig[i + c] ?? 0;
        const bv = blurred[i + c] ?? 0;
        data[i + c] = Math.min(255, Math.max(0, Math.round(v + (v - bv) * gain)));
      }
    }
  }

  // 3. Sharpen (fine 3x3 unsharp mask)
  if (sharpen >= 0.5) {
    const orig = new Uint8ClampedArray(data);
    const sharpAmt = (sharpen / 100) * 1.15;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * stride + x * 4;
        for (let c = 0; c < 3; c++) {
          const center = orig[idx + c] ?? 0;
          const avg =
            ((orig[idx - 4 + c] ?? 0) +
              (orig[idx + 4 + c] ?? 0) +
              (orig[idx - stride + c] ?? 0) +
              (orig[idx + stride + c] ?? 0)) *
            0.25;
          data[idx + c] = Math.min(
            255,
            Math.max(0, Math.round(center + (center - avg) * sharpAmt)),
          );
        }
      }
    }
  }
}

export function renderGeometryToCanvas(
  sourceImg: HTMLImageElement,
  targetCanvas: HTMLCanvasElement,
  params: EditParams,
  applyCropRect: boolean,
  maxEdge = 1280,
): void {
  const rotTurns = ((params.crop.rotateQuarterTurns % 4) + 4) % 4;
  const swap = rotTurns === 1 || rotTurns === 3;
  const baseW = swap ? sourceImg.naturalHeight : sourceImg.naturalWidth;
  const baseH = swap ? sourceImg.naturalWidth : sourceImg.naturalHeight;
  if (baseW <= 0 || baseH <= 0) return;

  const rect = applyCropRect ? params.crop.rect : { x: 0, y: 0, width: 1, height: 1 };
  const cropW = Math.max(1, baseW * rect.width);
  const cropH = Math.max(1, baseH * rect.height);
  const scale = maxEdge > 0 ? Math.min(1, maxEdge / Math.max(cropW, cropH)) : 1;

  const outW = Math.max(1, Math.round(cropW * scale));
  const outH = Math.max(1, Math.round(cropH * scale));
  if (targetCanvas.width !== outW) targetCanvas.width = outW;
  if (targetCanvas.height !== outH) targetCanvas.height = outH;

  const ctx = targetCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;

  ctx.save();
  ctx.clearRect(0, 0, outW, outH);
  ctx.translate(outW / 2, outH / 2);

  if (applyCropRect) {
    ctx.translate(
      (0.5 - (rect.x + rect.width / 2)) * baseW * scale,
      (0.5 - (rect.y + rect.height / 2)) * baseH * scale,
    );
  }

  // Always preview straightenDeg (even on Crop tab) with inscribed auto-zoom to eliminate corner voids
  if (Math.abs(params.crop.straightenDeg) >= 0.05) {
    const rad = (params.crop.straightenDeg * Math.PI) / 180;
    const aspect = Math.max(baseW / Math.max(1, baseH), baseH / Math.max(1, baseW));
    const zoom = Math.max(1, Math.abs(Math.cos(rad)) + Math.abs(Math.sin(rad)) * aspect);
    ctx.scale(zoom, zoom);
    ctx.rotate(rad);
  }

  ctx.rotate((rotTurns * Math.PI) / 2);
  ctx.scale(params.crop.flipH ? -1 : 1, params.crop.flipV ? -1 : 1);

  const drawW = sourceImg.naturalWidth * scale;
  const drawH = sourceImg.naturalHeight * scale;
  ctx.drawImage(sourceImg, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

export function applyRetouchToImageData(imageData: ImageData, ops: readonly RetouchOp[]): void {
  if (ops.length === 0) return;
  const { data, width, height } = imageData;
  const maxDim = Math.max(width, height);

  for (const op of ops) {
    const cx = Math.round(op.x * width);
    const cy = Math.round(op.y * height);
    const r = Math.max(2, op.radius * maxDim);
    const ri = Math.ceil(r);
    const sxC = op.sourceX !== undefined ? Math.round(op.sourceX * width) : cx - ri;
    const syC = op.sourceY !== undefined ? Math.round(op.sourceY * height) : cy - ri;

    // [OPTIMASI-#3] Ekstrak ROI kecil lokal agar retouch preview tidak menggandakan seluruh ImageData.
    let roi: { rx0: number; ry0: number; rw: number; rh: number; buf: Uint8ClampedArray } | null =
      null;
    if (op.kind !== "redEye") {
      let rx0: number;
      let ry0: number;
      let rx1: number;
      let ry1: number;
      if (op.kind === "clone") {
        rx0 = Math.max(0, sxC - ri);
        ry0 = Math.max(0, syC - ri);
        rx1 = Math.min(width - 1, sxC + ri);
        ry1 = Math.min(height - 1, syC + ri);
      } else {
        const spread = Math.ceil(r * 1.65);
        rx0 = Math.max(0, cx - spread);
        ry0 = Math.max(0, cy - spread);
        rx1 = Math.min(width - 1, cx + spread);
        ry1 = Math.min(height - 1, cy + spread);
      }
      const rw = Math.max(1, rx1 - rx0 + 1);
      const rh = Math.max(1, ry1 - ry0 + 1);
      const roiBuf = new Uint8ClampedArray(rw * rh * 4);
      for (let row = 0; row < rh; row++) {
        const srcOff = ((ry0 + row) * width + rx0) * 4;
        roiBuf.set(data.subarray(srcOff, srcOff + rw * 4), row * rw * 4);
      }
      roi = { rx0, ry0, rw, rh, buf: roiBuf };
    }

    const sampleRoi = (
      curRoi: { rx0: number; ry0: number; rw: number; rh: number; buf: Uint8ClampedArray },
      sxf: number,
      syf: number,
    ): [number, number, number] => {
      const sx = Math.min(curRoi.rx0 + curRoi.rw - 1, Math.max(curRoi.rx0, Math.round(sxf)));
      const sy = Math.min(curRoi.ry0 + curRoi.rh - 1, Math.max(curRoi.ry0, Math.round(syf)));
      const sIdx = ((sy - curRoi.ry0) * curRoi.rw + (sx - curRoi.rx0)) * 4;
      return [curRoi.buf[sIdx] ?? 0, curRoi.buf[sIdx + 1] ?? 0, curRoi.buf[sIdx + 2] ?? 0];
    };

    for (let dy = -ri; dy <= ri; dy++) {
      for (let dx = -ri; dx <= ri; dx++) {
        const px = cx + dx;
        const py = cy + dy;
        if (px < 0 || py < 0 || px >= width || py >= height) continue;
        const dist = Math.hypot(dx, dy);
        if (dist > r) continue;
        const t = 1 - dist / r;
        const w = t * t * (3 - 2 * t);
        const idx = (py * width + px) * 4;

        if (op.kind === "redEye") {
          const pr = data[idx] ?? 0;
          const pg = data[idx + 1] ?? 0;
          const pb = data[idx + 2] ?? 0;
          if (pr > pg * 1.28 && pr > pb * 1.28 && pr > 45 && !(pg > 190 && pb > 190)) {
            const pupil = Math.min(85, (pg + pb) * 0.28);
            const blend = w * 0.92;
            data[idx] = Math.round(pr * (1 - blend) + pupil * blend);
            data[idx + 1] = Math.round(pg * (1 - blend * 0.5) + pupil * (blend * 0.5));
            data[idx + 2] = Math.round(pb * (1 - blend * 0.5) + pupil * (blend * 0.5));
          }
        } else if (roi && op.kind === "spotHeal") {
          const ringR = r * 1.25;
          let hr = 0;
          let hg = 0;
          let hb = 0;
          if (dist < 0.75) {
            for (let k = 0; k < 8; k++) {
              const ang = (k / 8) * Math.PI * 2;
              const [sr, sg, sb] = sampleRoi(
                roi,
                cx + Math.cos(ang) * ringR,
                cy + Math.sin(ang) * ringR,
              );
              hr += sr;
              hg += sg;
              hb += sb;
            }
            hr /= 8;
            hg /= 8;
            hb /= 8;
          } else {
            const ux = dx / dist;
            const uy = dy / dist;
            const radialDist = r * 1.15 + (r - dist) * 0.28;
            const [mr, mg, mb] = sampleRoi(roi, cx + ux * radialDist, cy + uy * radialDist);
            const [or, og, ob] = sampleRoi(roi, cx - ux * ringR, cy - uy * ringR);
            const oppW = (1 - dist / r) * 0.35;
            hr = mr * (1 - oppW) + or * oppW;
            hg = mg * (1 - oppW) + og * oppW;
            hb = mb * (1 - oppW) + ob * oppW;
          }
          data[idx] = Math.round((data[idx] ?? 0) * (1 - w) + hr * w);
          data[idx + 1] = Math.round((data[idx + 1] ?? 0) * (1 - w) + hg * w);
          data[idx + 2] = Math.round((data[idx + 2] ?? 0) * (1 - w) + hb * w);
        } else if (roi) {
          const [sr, sg, sb] = sampleRoi(roi, sxC + dx, syC + dy);
          data[idx] = Math.round((data[idx] ?? 0) * (1 - w) + sr * w);
          data[idx + 1] = Math.round((data[idx + 1] ?? 0) * (1 - w) + sg * w);
          data[idx + 2] = Math.round((data[idx + 2] ?? 0) * (1 - w) + sb * w);
        }
      }
    }
  }
}

export function drawMarkupLayersOnContext(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layers: readonly MarkupLayer[],
  selectedId: string | null = null,
): void {
  const dimScale = Math.max(0.25, Math.max(width, height) / 1280);
  for (const layer of layers) {
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    ctx.strokeStyle = layer.color;
    ctx.fillStyle = layer.color;
    const strokeW = Math.max(1, layer.strokeWidth * dimScale);
    ctx.lineWidth = strokeW;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    let selX = layer.x * width;
    let selY = layer.y * height;
    let selW = layer.width * width;
    let selH = layer.height * height;

    if (layer.kind === "pen" || layer.kind === "highlighter") {
      if (layer.points.length > 0) {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        ctx.beginPath();
        layer.points.forEach((pt, idx) => {
          const px = pt.x * width;
          const py = pt.y * height;
          minX = Math.min(minX, px);
          minY = Math.min(minY, py);
          maxX = Math.max(maxX, px);
          maxY = Math.max(maxY, py);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
        selX = minX;
        selY = minY;
        selW = Math.max(16, maxX - minX);
        selH = Math.max(16, maxY - minY);
      }
    } else if (layer.kind === "line" || layer.kind === "arrow") {
      const x0 = layer.x * width;
      const y0 = layer.y * height;
      const x1 = (layer.x + layer.width) * width;
      const y1 = (layer.y + layer.height) * height;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      if (layer.kind === "arrow") {
        const ang = Math.atan2(y1 - y0, x1 - x0);
        const head = Math.max(12 * dimScale, strokeW * 2.4);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 + Math.cos(ang + 2.6) * head, y1 + Math.sin(ang + 2.6) * head);
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 + Math.cos(ang - 2.6) * head, y1 + Math.sin(ang - 2.6) * head);
        ctx.stroke();
      }
      selX = Math.min(x0, x1);
      selY = Math.min(y0, y1);
      selW = Math.max(16, Math.abs(x1 - x0));
      selH = Math.max(16, Math.abs(y1 - y0));
    } else if (layer.kind === "rect") {
      ctx.strokeRect(layer.x * width, layer.y * height, layer.width * width, layer.height * height);
      selX = Math.min(layer.x, layer.x + layer.width) * width;
      selY = Math.min(layer.y, layer.y + layer.height) * height;
      selW = Math.abs(layer.width * width);
      selH = Math.abs(layer.height * height);
    } else if (layer.kind === "ellipse") {
      const cx = (layer.x + layer.width * 0.5) * width;
      const cy = (layer.y + layer.height * 0.5) * height;
      const rx = Math.max(1, Math.abs(layer.width * 0.5 * width));
      const ry = Math.max(1, Math.abs(layer.height * 0.5 * height));
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      selX = Math.min(layer.x, layer.x + layer.width) * width;
      selY = Math.min(layer.y, layer.y + layer.height) * height;
      selW = Math.abs(layer.width * width);
      selH = Math.abs(layer.height * height);
    } else if (layer.kind === "text") {
      const fontSize = (layer.fontSize ?? 28) * dimScale;
      const text = layer.text ?? "Teks";
      ctx.font = `600 ${fontSize}px Inter, "Segoe UI", sans-serif`;
      ctx.textBaseline = "top";
      ctx.fillText(text, layer.x * width, layer.y * height);
      const m = ctx.measureText(text);
      selW = Math.max(24, m.width);
      selH = Math.max(fontSize * 1.15, 24);
    }

    if (selectedId === layer.id) {
      ctx.globalAlpha = 1;
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = "#4C8DFF";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(selX - 4, selY - 4, Math.max(16, selW) + 8, Math.max(16, selH) + 8);
    }
    ctx.restore();
  }
}

export function renderFullEditToCanvas(
  sourceImg: HTMLImageElement,
  params: EditParams,
  maxEdge = 4096,
): HTMLCanvasElement {
  const work = document.createElement("canvas");
  renderGeometryToCanvas(sourceImg, work, params, true, maxEdge);
  const w = work.width;
  const h = work.height;
  const ctx = work.getContext("2d", { willReadFrequently: true });
  if (!ctx || w === 0 || h === 0) return work;

  const imgData = ctx.getImageData(0, 0, w, h);
  processImageDataInPlace(imgData, params);
  applyRetouchToImageData(imgData, params.retouch);
  ctx.putImageData(imgData, 0, 0);
  drawMarkupLayersOnContext(ctx, w, h, params.markup, null);

  if (params.resize.enabled && params.resize.width > 0 && params.resize.height > 0) {
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(params.resize.width));
    out.height = Math.max(1, Math.round(params.resize.height));
    const octx = out.getContext("2d");
    if (octx) {
      octx.imageSmoothingEnabled = params.resize.resample !== "nearest";
      octx.imageSmoothingQuality = params.resize.resample === "bilinear" ? "medium" : "high";
      octx.drawImage(work, 0, 0, out.width, out.height);
      return out;
    }
  }
  return work;
}

export async function renderFullEditToBlob(
  sourceImg: HTMLImageElement,
  params: EditParams,
  format: "jpeg" | "png" | "webp",
  quality: number,
): Promise<{ blob: Blob; width: number; height: number }> {
  const canvas = renderFullEditToCanvas(sourceImg, params, 4096);
  const mime = format === "png" ? "image/png" : format === "webp" ? "image/webp" : "image/jpeg";
  const q = format === "png" ? undefined : Math.min(1, Math.max(0.1, quality / 100));
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, mime, q));
  if (!blob) {
    throw new Error("Gagal merender gambar ekspor");
  }
  return { blob, width: canvas.width, height: canvas.height };
}
