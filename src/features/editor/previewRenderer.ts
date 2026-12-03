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

function buildCurveLut(points: readonly CurvePoint[]): Float32Array {
  const lut = new Float32Array(256);
  if (points.length < 2) {
    for (let i = 0; i < 256; i++) lut[i] = i / 255;
    return lut;
  }
  const sorted = [...points].sort((a, b) => a.x - b.x);
  const first = sorted[0] ?? { x: 0, y: 0 };
  const last = sorted[sorted.length - 1] ?? { x: 1, y: 1 };

  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    if (x <= first.x) {
      lut[i] = clamp01(first.y);
      continue;
    }
    if (x >= last.x) {
      lut[i] = clamp01(last.y);
      continue;
    }
    let val = x;
    for (let j = 0; j < sorted.length - 1; j++) {
      const p0 = sorted[j];
      const p1 = sorted[j + 1];
      if (p0 && p1 && x >= p0.x && x <= p1.x) {
        const t = (x - p0.x) / Math.max(1e-5, p1.x - p0.x);
        val = p0.y + t * (p1.y - p0.y);
        break;
      }
    }
    lut[i] = clamp01(val);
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
  const scale = Math.min(1, maxEdge / Math.max(cropW, cropH));

  const outW = Math.max(1, Math.round(cropW * scale));
  const outH = Math.max(1, Math.round(cropH * scale));
  if (targetCanvas.width !== outW) targetCanvas.width = outW;
  if (targetCanvas.height !== outH) targetCanvas.height = outH;

  const ctx = targetCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;

  ctx.save();
  ctx.clearRect(0, 0, outW, outH);
  ctx.translate(outW / 2, outH / 2);

  if (applyCropRect && Math.abs(params.crop.straightenDeg) > 0.05) {
    ctx.rotate((params.crop.straightenDeg * Math.PI) / 180);
  }

  ctx.translate(
    (0.5 - (rect.x + rect.width / 2)) * baseW * scale,
    (0.5 - (rect.y + rect.height / 2)) * baseH * scale,
  );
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
        const spread = Math.ceil(r * 1.4);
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

    for (let dy = -ri; dy <= ri; dy++) {
      for (let dx = -ri; dx <= ri; dx++) {
        const px = cx + dx;
        const py = cy + dy;
        if (px < 0 || py < 0 || px >= width || py >= height) continue;
        const dist = Math.hypot(dx, dy);
        if (dist > r) continue;
        const w = 1 - dist / r;
        const idx = (py * width + px) * 4;

        if (op.kind === "redEye") {
          const pr = data[idx] ?? 0;
          const pg = data[idx + 1] ?? 0;
          const pb = data[idx + 2] ?? 0;
          if (pr > pg * 1.35 && pr > pb * 1.35) {
            const target = (pg + pb) * 0.5;
            data[idx] = Math.round(pr * (1 - w) + target * w);
          }
        } else if (roi) {
          const sx =
            op.kind === "clone"
              ? Math.min(roi.rx0 + roi.rw - 1, Math.max(roi.rx0, sxC + dx))
              : Math.min(roi.rx0 + roi.rw - 1, Math.max(roi.rx0, Math.round(cx + dx * 1.4)));
          const sy =
            op.kind === "clone"
              ? Math.min(roi.ry0 + roi.rh - 1, Math.max(roi.ry0, syC + dy))
              : Math.min(roi.ry0 + roi.rh - 1, Math.max(roi.ry0, Math.round(cy + dy * 1.4)));
          const sIdx = ((sy - roi.ry0) * roi.rw + (sx - roi.rx0)) * 4;
          for (let c = 0; c < 3; c++) {
            data[idx + c] = Math.round(
              (data[idx + c] ?? 0) * (1 - w) + (roi.buf[sIdx + c] ?? 0) * w,
            );
          }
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
  for (const layer of layers) {
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    ctx.strokeStyle = layer.color;
    ctx.fillStyle = layer.color;
    ctx.lineWidth = layer.strokeWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (layer.kind === "pen" || layer.kind === "highlighter") {
      if (layer.points.length > 0) {
        ctx.beginPath();
        layer.points.forEach((pt, idx) => {
          const px = pt.x * width;
          const py = pt.y * height;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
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
        const head = Math.max(12, layer.strokeWidth * 2.4);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 + Math.cos(ang + 2.6) * head, y1 + Math.sin(ang + 2.6) * head);
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 + Math.cos(ang - 2.6) * head, y1 + Math.sin(ang - 2.6) * head);
        ctx.stroke();
      }
    } else if (layer.kind === "rect") {
      ctx.strokeRect(layer.x * width, layer.y * height, layer.width * width, layer.height * height);
    } else if (layer.kind === "ellipse") {
      const cx = (layer.x + layer.width * 0.5) * width;
      const cy = (layer.y + layer.height * 0.5) * height;
      const rx = Math.max(1, Math.abs(layer.width * 0.5 * width));
      const ry = Math.max(1, Math.abs(layer.height * 0.5 * height));
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (layer.kind === "text") {
      const fontSize = layer.fontSize ?? 28;
      ctx.font = `600 ${fontSize}px Inter, "Segoe UI", sans-serif`;
      ctx.textBaseline = "top";
      ctx.fillText(layer.text ?? "Teks", layer.x * width, layer.y * height);
    }

    if (selectedId === layer.id) {
      ctx.globalAlpha = 1;
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = "#4C8DFF";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(
        layer.x * width - 4,
        layer.y * height - 4,
        Math.max(24, layer.width * width) + 8,
        Math.max(24, layer.height * height) + 8,
      );
    }
    ctx.restore();
  }
}
