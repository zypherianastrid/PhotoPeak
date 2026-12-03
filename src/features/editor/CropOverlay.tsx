import { useRef, useState, type PointerEvent } from "react";
import type { CropGridMode, CropRect } from "./editTypes";

interface CropOverlayProps {
  rect: CropRect;
  grid: CropGridMode;
  aspectRatio: number | null;
  onChange: (next: CropRect) => void;
}

type DragHandle = "move" | "nw" | "ne" | "sw" | "se";

export function CropOverlay({ rect, grid, aspectRatio, onChange }: CropOverlayProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [dragHandle, setDragHandle] = useState<DragHandle | null>(null);
  const startRef = useRef({ x: 0, y: 0, rect });

  const startDrag = (handle: DragHandle) => (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragHandle(handle);
    startRef.current = { x: e.clientX, y: e.clientY, rect };
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragHandle || !wrapRef.current) return;
    const box = wrapRef.current.getBoundingClientRect();
    const dx = (e.clientX - startRef.current.x) / Math.max(1, box.width);
    const dy = (e.clientY - startRef.current.y) / Math.max(1, box.height);
    const base = startRef.current.rect;

    if (dragHandle === "move") {
      const nx = Math.min(1 - base.width, Math.max(0, base.x + dx));
      const ny = Math.min(1 - base.height, Math.max(0, base.y + dy));
      onChange({ ...base, x: nx, y: ny });
      return;
    }

    let x = base.x;
    let y = base.y;
    let w = base.width;
    let h = base.height;

    if (dragHandle.includes("e")) w = Math.min(1 - x, Math.max(0.1, base.width + dx));
    if (dragHandle.includes("s")) h = Math.min(1 - y, Math.max(0.1, base.height + dy));
    if (dragHandle.includes("w")) {
      const nextX = Math.min(base.x + base.width - 0.1, Math.max(0, base.x + dx));
      w = base.width + (base.x - nextX);
      x = nextX;
    }
    if (dragHandle.includes("n")) {
      const nextY = Math.min(base.y + base.height - 0.1, Math.max(0, base.y + dy));
      h = base.height + (base.y - nextY);
      y = nextY;
    }

    if (aspectRatio && box.height > 0) {
      const boxAspect = box.width / box.height;
      h = Math.min(1 - y, Math.max(0.1, (w * boxAspect) / aspectRatio));
    }

    onChange({ x, y, width: w, height: h });
  };

  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragHandle) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragHandle(null);
  };

  const lines = grid === "thirds" ? [33.33, 66.66] : grid === "golden" ? [38.2, 61.8] : [];

  return (
    <div
      ref={wrapRef}
      data-testid="crop-overlay"
      style={{ position: "absolute", inset: 0, pointerEvents: "auto" }}
      onPointerMove={onMove}
      onPointerUp={endDrag}
    >
      <div
        style={{
          position: "absolute",
          left: `${rect.x * 100}%`,
          top: `${rect.y * 100}%`,
          width: `${rect.width * 100}%`,
          height: `${rect.height * 100}%`,
          border: "2px solid #E8EAED",
          boxShadow: "0 0 0 9999px rgba(10, 12, 16, 0.55)",
          cursor: "move",
        }}
        onPointerDown={startDrag("move")}
      >
        {lines.map((pct) => (
          <div key={`v-${pct}`}>
            <div
              style={{
                position: "absolute",
                left: `${pct}%`,
                top: 0,
                bottom: 0,
                width: 1,
                background: "rgba(232,234,237,0.4)",
                pointerEvents: "none",
              }}
            />
            <div
              style={{
                position: "absolute",
                top: `${pct}%`,
                left: 0,
                right: 0,
                height: 1,
                background: "rgba(232,234,237,0.4)",
                pointerEvents: "none",
              }}
            />
          </div>
        ))}

        {(
          [
            { id: "nw", top: -6, left: -6, cursor: "nwse-resize" },
            { id: "ne", top: -6, right: -6, cursor: "nesw-resize" },
            { id: "sw", bottom: -6, left: -6, cursor: "nesw-resize" },
            { id: "se", bottom: -6, right: -6, cursor: "nwse-resize" },
          ] as const
        ).map((corner) => (
          <div
            key={corner.id}
            style={{
              position: "absolute",
              width: 12,
              height: 12,
              borderRadius: 3,
              background: "#4C8DFF",
              border: "1.5px solid #FFFFFF",
              ...corner,
            }}
            onPointerDown={startDrag(corner.id)}
          />
        ))}
      </div>
    </div>
  );
}
