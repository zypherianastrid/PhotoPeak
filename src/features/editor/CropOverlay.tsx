import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useEditorStore } from "../../stores/editorStore";
import type { CropGridMode, CropRect } from "./editTypes";

interface CropOverlayProps {
  rect: CropRect;
  grid: CropGridMode;
  aspectRatio: number | null;
  onChange: (next: CropRect) => void;
}

type DragHandle = "move" | "nw" | "ne" | "sw" | "se" | "n" | "s" | "e" | "w";

const MIN_SIZE = 0.08;

export function CropOverlay({ rect, grid, aspectRatio, onChange }: CropOverlayProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const beginHistoryBatch = useEditorStore((s) => s.beginHistoryBatch);
  const endHistoryBatch = useEditorStore((s) => s.endHistoryBatch);
  const [dragHandle, setDragHandle] = useState<DragHandle | null>(null);
  const startRef = useRef({ x: 0, y: 0, rect });

  const startDrag = (handle: DragHandle) => (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    beginHistoryBatch();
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

    const boxAspect = box.width / Math.max(1, box.height);
    const anchorRight = base.x + base.width;
    const anchorBottom = base.y + base.height;

    if (!aspectRatio) {
      let x = base.x;
      let y = base.y;
      let w = base.width;
      let h = base.height;
      if (dragHandle.includes("e")) w = Math.min(1 - x, Math.max(MIN_SIZE, base.width + dx));
      if (dragHandle.includes("s")) h = Math.min(1 - y, Math.max(MIN_SIZE, base.height + dy));
      if (dragHandle.includes("w")) {
        const nextX = Math.min(anchorRight - MIN_SIZE, Math.max(0, base.x + dx));
        w = anchorRight - nextX;
        x = nextX;
      }
      if (dragHandle.includes("n")) {
        const nextY = Math.min(anchorBottom - MIN_SIZE, Math.max(0, base.y + dy));
        h = anchorBottom - nextY;
        y = nextY;
      }
      onChange({ x, y, width: w, height: h });
      return;
    }

    // Aspect-locked resize: derive secondary dimension and clamp both within bounds preserving exact ratio
    const normRatio = aspectRatio / Math.max(0.01, boxAspect); // normalized width / normalized height
    let maxW = 1;
    let maxH = 1;
    let rawW = base.width;
    let rawH = base.height;

    if (dragHandle === "n" || dragHandle === "s") {
      rawH = dragHandle === "s" ? base.height + dy : base.height - dy;
      maxH = dragHandle === "s" ? 1 - base.y : anchorBottom;
      maxW = 1;
      const clampedH = Math.min(maxH, maxW / normRatio, Math.max(MIN_SIZE, rawH));
      const clampedW = clampedH * normRatio;
      const y = dragHandle === "s" ? base.y : anchorBottom - clampedH;
      const cx = base.x + base.width * 0.5;
      const x = Math.min(1 - clampedW, Math.max(0, cx - clampedW * 0.5));
      onChange({ x, y, width: clampedW, height: clampedH });
      return;
    }

    if (dragHandle === "e" || dragHandle === "w") {
      rawW = dragHandle === "e" ? base.width + dx : base.width - dx;
      maxW = dragHandle === "e" ? 1 - base.x : anchorRight;
      maxH = 1;
      const clampedW = Math.min(maxW, maxH * normRatio, Math.max(MIN_SIZE, rawW));
      const clampedH = clampedW / normRatio;
      const x = dragHandle === "e" ? base.x : anchorRight - clampedW;
      const cy = base.y + base.height * 0.5;
      const y = Math.min(1 - clampedH, Math.max(0, cy - clampedH * 0.5));
      onChange({ x, y, width: clampedW, height: clampedH });
      return;
    }

    // Corner handles (nw, ne, sw, se)
    const fromLeft = dragHandle.includes("w");
    const fromTop = dragHandle.includes("n");
    maxW = fromLeft ? anchorRight : 1 - base.x;
    maxH = fromTop ? anchorBottom : 1 - base.y;
    rawW = fromLeft ? base.width - dx : base.width + dx;

    const minW = Math.max(MIN_SIZE, MIN_SIZE * normRatio);
    const clampedW = Math.min(maxW, maxH * normRatio, Math.max(minW, rawW));
    const clampedH = clampedW / normRatio;
    const x = fromLeft ? anchorRight - clampedW : base.x;
    const y = fromTop ? anchorBottom - clampedH : base.y;
    onChange({ x, y, width: clampedW, height: clampedH });
  };

  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragHandle) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragHandle(null);
    endHistoryBatch();
  };

  const handleBoxKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onChange({ ...rect, x: Math.max(0, rect.x - step) });
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onChange({ ...rect, x: Math.min(1 - rect.width, rect.x + step) });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      onChange({ ...rect, y: Math.max(0, rect.y - step) });
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      onChange({ ...rect, y: Math.min(1 - rect.height, rect.y + step) });
    }
  };

  const lines = grid === "thirds" ? [33.33, 66.66] : grid === "golden" ? [38.2, 61.8] : [];

  return (
    <div
      ref={wrapRef}
      data-testid="crop-overlay"
      style={{ position: "absolute", inset: 0, pointerEvents: "auto", touchAction: "none" }}
      onPointerMove={onMove}
      onPointerUp={endDrag}
      onLostPointerCapture={endDrag}
    >
      <div
        role="region"
        tabIndex={0}
        aria-label="Area potong. Gunakan tombol panah untuk menggeser."
        style={{
          position: "absolute",
          left: `${rect.x * 100}%`,
          top: `${rect.y * 100}%`,
          width: `${rect.width * 100}%`,
          height: `${rect.height * 100}%`,
          border: "2px solid #E8EAED",
          boxShadow: "0 0 0 9999px rgba(10, 12, 16, 0.55)",
          cursor: "move",
          touchAction: "none",
          userSelect: "none",
          WebkitUserSelect: "none",
        }}
        onPointerDown={startDrag("move")}
        onKeyDown={handleBoxKeyDown}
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

        {/* 4 Edge Handles */}
        {(
          [
            {
              id: "n",
              top: -5,
              left: "50%",
              marginLeft: -12,
              width: 24,
              height: 8,
              cursor: "ns-resize",
            },
            {
              id: "s",
              bottom: -5,
              left: "50%",
              marginLeft: -12,
              width: 24,
              height: 8,
              cursor: "ns-resize",
            },
            {
              id: "w",
              left: -5,
              top: "50%",
              marginTop: -12,
              width: 8,
              height: 24,
              cursor: "ew-resize",
            },
            {
              id: "e",
              right: -5,
              top: "50%",
              marginTop: -12,
              width: 8,
              height: 24,
              cursor: "ew-resize",
            },
          ] as const
        ).map((edge) => (
          <div
            key={edge.id}
            data-testid={`crop-handle-${edge.id}`}
            style={{
              position: "absolute",
              borderRadius: 4,
              background: "#E8EAED",
              border: "1px solid #16171A",
              touchAction: "none",
              ...edge,
            }}
            onPointerDown={startDrag(edge.id)}
          />
        ))}

        {/* 4 Corner Handles */}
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
            data-testid={`crop-handle-${corner.id}`}
            style={{
              position: "absolute",
              width: 12,
              height: 12,
              borderRadius: 3,
              background: "#4C8DFF",
              border: "1.5px solid #FFFFFF",
              touchAction: "none",
              ...corner,
            }}
            onPointerDown={startDrag(corner.id)}
          />
        ))}
      </div>
    </div>
  );
}
