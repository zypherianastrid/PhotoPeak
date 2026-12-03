import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Slider } from "./Slider";
import { TextField } from "./TextField";
import { clamp, cx, onActivateKey } from "./utils/keyboard";
import styles from "./ColorPicker.module.css";

interface Hsv {
  h: number;
  s: number;
  v: number;
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToHsv(hex: string): Hsv | null {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

export interface ColorPreset {
  readonly id: string;
  readonly hex: string;
  readonly label: string;
}

const DEFAULT_PRESETS: readonly ColorPreset[] = [
  { id: "blue", hex: "#4C8DFF", label: "Biru" },
  { id: "teal", hex: "#2DD4A8", label: "Hijau Toska" },
  { id: "amber", hex: "#F2994A", label: "Oranye" },
  { id: "pink", hex: "#E5568C", label: "Merah Muda" },
  { id: "purple", hex: "#9B7BFF", label: "Ungu" },
];

export interface ColorPickerProps {
  value: string;
  onValueChange: (hex: string) => void;
  presets?: ReadonlyArray<ColorPreset>;
  className?: string;
  testId?: string;
  hexTestId?: string;
}

export function ColorPicker({
  value,
  onValueChange,
  presets = DEFAULT_PRESETS,
  className,
  testId,
  hexTestId,
}: ColorPickerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value) ?? { h: 218, s: 0.7, v: 1 });
  const [hexDraft, setHexDraft] = useState(value.toUpperCase());
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    setHexDraft(value.toUpperCase());
    const parsed = hexToHsv(value);
    if (parsed) setHsv(parsed);
  }, [value]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = `hsl(${hsv.h}, 100%, 50%)`;
    ctx.fillRect(0, 0, w, h);

    const whiteGrad = ctx.createLinearGradient(0, 0, w, 0);
    whiteGrad.addColorStop(0, "rgba(255,255,255,1)");
    whiteGrad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = whiteGrad;
    ctx.fillRect(0, 0, w, h);

    const blackGrad = ctx.createLinearGradient(0, 0, 0, h);
    blackGrad.addColorStop(0, "rgba(0,0,0,0)");
    blackGrad.addColorStop(1, "rgba(0,0,0,1)");
    ctx.fillStyle = blackGrad;
    ctx.fillRect(0, 0, w, h);
  }, [hsv.h]);

  const updateSvFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const s = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const v = clamp(1 - (e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    const nextHsv = { h: hsv.h, s, v };
    setHsv(nextHsv);
    const hex = hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v);
    setHexDraft(hex);
    onValueChange(hex);
  };

  return (
    <div data-testid={testId} className={cx(styles.picker, className)}>
      <div
        className={styles.svWrap}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          updateSvFromPointer(e);
        }}
        onPointerMove={(e) => {
          if (dragging) updateSvFromPointer(e);
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          setDragging(false);
        }}
      >
        <canvas ref={canvasRef} width={248} height={140} className={styles.svCanvas} />
        <div
          className={styles.svCursor}
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
        />
      </div>

      <Slider
        value={Math.round(hsv.h)}
        min={0}
        max={359}
        step={1}
        label="Hue"
        formatValue={(v) => `${v}°`}
        onValueChange={(nextHue) => {
          const next = { ...hsv, h: nextHue };
          setHsv(next);
          const hex = hsvToHex(next.h, next.s, next.v);
          setHexDraft(hex);
          onValueChange(hex);
        }}
      />

      <div className={styles.row}>
        <div className={styles.preview} style={{ backgroundColor: value }} />
        <div className={styles.hexWrap} data-testid={hexTestId}>
          <TextField
            value={hexDraft}
            clearable={false}
            ariaLabel="Kode warna Hex"
            onValueChange={(next) => {
              const upper = next.toUpperCase();
              setHexDraft(upper);
              if (hexToHsv(upper)) {
                onValueChange(upper.startsWith("#") ? upper : `#${upper}`);
              }
            }}
          />
        </div>
      </div>

      <div className={styles.swatches} role="radiogroup" aria-label="Preset warna">
        {presets.map((p) => {
          const active = value.toUpperCase() === p.hex.toUpperCase();
          return (
            <div
              key={p.id}
              role="radio"
              tabIndex={0}
              aria-checked={active}
              aria-label={p.label}
              data-testid={`sc-colorpicker-swatch-${p.id}`}
              className={cx(styles.swatch, active && styles.swatchActive)}
              style={{ backgroundColor: p.hex }}
              onClick={() => onValueChange(p.hex)}
              onKeyDown={onActivateKey(() => onValueChange(p.hex))}
            />
          );
        })}
      </div>
    </div>
  );
}
