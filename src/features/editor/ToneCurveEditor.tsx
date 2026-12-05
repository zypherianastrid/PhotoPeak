import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { cx, onActivateKey } from "../../components/ui/utils/keyboard";
import { useEditorStore } from "../../stores/editorStore";
import type { CurvePoint, ToneCurveParams } from "./editTypes";
import { evaluateMonotoneCurve } from "./previewRenderer";
import styles from "./ToneCurveEditor.module.css";

type CurveChannel = "rgb" | "red" | "green" | "blue";

const CHANNEL_COLORS: Record<CurveChannel, string> = {
  rgb: "#E8EAED",
  red: "#F87171",
  green: "#4ADE80",
  blue: "#60A5FA",
};

interface ToneCurveEditorProps {
  value: ToneCurveParams;
  onChange: (next: ToneCurveParams) => void;
}

export function ToneCurveEditor({ value, onChange }: ToneCurveEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const beginHistoryBatch = useEditorStore((s) => s.beginHistoryBatch);
  const endHistoryBatch = useEditorStore((s) => s.endHistoryBatch);
  const [channel, setChannel] = useState<CurveChannel>("rgb");
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const points = value[channel];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle 4x4 grid
    ctx.strokeStyle = "rgba(154, 160, 169, 0.16)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const gx = (w * i) / 4;
      const gy = (h * i) / 4;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    // Diagonal baseline
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Smooth monotone cubic curve matching preview LUT
    const sorted = [...points].sort((a, b) => a.x - b.x);
    ctx.strokeStyle = CHANNEL_COLORS[channel];
    ctx.lineWidth = 2;
    ctx.beginPath();
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const x = i / steps;
      const y = evaluateMonotoneCurve(sorted, x);
      const px = x * w;
      const py = (1 - y) * h;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Control points
    sorted.forEach((pt) => {
      const px = pt.x * w;
      const py = (1 - pt.y) * h;
      ctx.fillStyle = CHANNEL_COLORS[channel];
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#16171A";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  }, [points, channel]);

  const toNormalized = (
    e: PointerEvent<HTMLCanvasElement> | MouseEvent<HTMLCanvasElement>,
  ): CurvePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.min(1, Math.max(0, 1 - (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x: Number(x.toFixed(3)), y: Number(y.toFixed(3)) };
  };

  const removePointAt = (e: MouseEvent<HTMLCanvasElement>) => {
    const pt = toNormalized(e);
    const hitIdx = points.findIndex((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 0.08);
    if (hitIdx > 0 && hitIdx < points.length - 1) {
      const next = points.filter((_, idx) => idx !== hitIdx);
      onChange({ ...value, [channel]: next });
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 2) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    beginHistoryBatch();
    const pt = toNormalized(e);
    const hitIdx = points.findIndex((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 0.08);
    if (hitIdx !== -1) {
      setDragIdx(hitIdx);
      return;
    }
    const next = [...points, pt].sort((a, b) => a.x - b.x);
    const insertedIdx = next.findIndex((p) => p.x === pt.x && p.y === pt.y);
    setDragIdx(insertedIdx);
    onChange({ ...value, [channel]: next });
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (dragIdx === null) return;
    const pt = toNormalized(e);
    const updated = points.map((p, idx) => {
      if (idx !== dragIdx) return p;
      if (idx === 0) return { x: 0, y: pt.y };
      if (idx === points.length - 1) return { x: 1, y: pt.y };
      const minX = (points[idx - 1]?.x ?? 0) + 0.02;
      const maxX = (points[idx + 1]?.x ?? 1) - 0.02;
      return { x: Math.min(maxX, Math.max(minX, pt.x)), y: pt.y };
    });
    onChange({ ...value, [channel]: updated });
  };

  const handlePointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (dragIdx === null) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragIdx(null);
    endHistoryBatch();
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.header}>
        <div className={styles.channels} role="radiogroup" aria-label="Kanal kurva">
          {(["rgb", "red", "green", "blue"] as const).map((ch) => (
            <div
              key={ch}
              role="radio"
              tabIndex={0}
              aria-checked={channel === ch}
              className={cx(styles.chBtn, channel === ch && styles.chBtnActive)}
              onClick={() => setChannel(ch)}
              onKeyDown={onActivateKey(() => setChannel(ch))}
            >
              {ch.toUpperCase()}
            </div>
          ))}
        </div>
        <span
          role="button"
          tabIndex={0}
          className={styles.resetLink}
          onClick={() =>
            onChange({
              ...value,
              [channel]: [
                { x: 0, y: 0 },
                { x: 1, y: 1 },
              ],
            })
          }
          onKeyDown={onActivateKey(() =>
            onChange({
              ...value,
              [channel]: [
                { x: 0, y: 0 },
                { x: 1, y: 1 },
              ],
            }),
          )}
        >
          Reset
        </span>
      </div>

      <div className={styles.canvasWrap}>
        <canvas
          ref={canvasRef}
          width={280}
          height={140}
          data-testid="tone-curve-canvas"
          className={styles.canvas}
          style={{ touchAction: "none" }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onLostPointerCapture={handlePointerUp}
          onDoubleClick={removePointAt}
          onContextMenu={(e) => {
            e.preventDefault();
            removePointAt(e);
          }}
        />
      </div>
    </div>
  );
}
