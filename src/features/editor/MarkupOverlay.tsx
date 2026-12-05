import { useRef, useState, type PointerEvent } from "react";
import { useEditorStore } from "../../stores/editorStore";
import type { CurvePoint, MarkupKind, MarkupLayer } from "./editTypes";

function distToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) return Math.hypot(px - ax, py - ay);
  const t = Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function hitTestLayer(layer: MarkupLayer, nx: number, ny: number): boolean {
  if (layer.kind === "pen" || layer.kind === "highlighter") {
    const tol = 0.035;
    if (layer.points.length === 1) {
      const p0 = layer.points[0];
      return p0 ? Math.hypot(p0.x - nx, p0.y - ny) < tol : false;
    }
    for (let i = 0; i < layer.points.length - 1; i++) {
      const a = layer.points[i];
      const b = layer.points[i + 1];
      if (a && b && distToSegment(nx, ny, a.x, a.y, b.x, b.y) < tol) return true;
    }
    return false;
  }
  if (layer.kind === "line" || layer.kind === "arrow") {
    return (
      distToSegment(nx, ny, layer.x, layer.y, layer.x + layer.width, layer.y + layer.height) < 0.035
    );
  }
  if (layer.kind === "text") {
    const fs = layer.fontSize ?? 28;
    const estW = Math.max(0.08, ((layer.text?.length ?? 4) * fs * 0.62) / 1280);
    const estH = Math.max(0.04, (fs * 1.25) / 800);
    return (
      nx >= layer.x - 0.02 &&
      nx <= layer.x + estW + 0.02 &&
      ny >= layer.y - 0.02 &&
      ny <= layer.y + estH + 0.02
    );
  }
  const minX = Math.min(layer.x, layer.x + layer.width) - 0.025;
  const maxX = Math.max(layer.x, layer.x + layer.width) + 0.025;
  const minY = Math.min(layer.y, layer.y + layer.height) - 0.025;
  const maxY = Math.max(layer.y, layer.y + layer.height) + 0.025;
  return nx >= minX && nx <= maxX && ny >= minY && ny <= maxY;
}

export function MarkupOverlay() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const present = useEditorStore((s) => s.present);
  const markupTool = useEditorStore((s) => s.markupTool);
  const markupColor = useEditorStore((s) => s.markupColor);
  const markupStrokeWidth = useEditorStore((s) => s.markupStrokeWidth);
  const markupFontSize = useEditorStore((s) => s.markupFontSize);
  const markupOpacity = useEditorStore((s) => s.markupOpacity);
  const selectedMarkupId = useEditorStore((s) => s.selectedMarkupId);

  const commitParams = useEditorStore((s) => s.commitParams);
  const beginHistoryBatch = useEditorStore((s) => s.beginHistoryBatch);
  const endHistoryBatch = useEditorStore((s) => s.endHistoryBatch);
  const setSelectedMarkupId = useEditorStore((s) => s.setSelectedMarkupId);

  const [activeLayerId, setActiveLayerId] = useState<string | null>(null);
  const [erasing, setErasing] = useState(false);
  const dragMoveRef = useRef<{ id: string; lastX: number; lastY: number } | null>(null);

  const toNorm = (e: PointerEvent<HTMLDivElement>): CurvePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const eraseAt = (pt: CurvePoint) => {
    const current = useEditorStore.getState().present.markup;
    const hit = [...current].reverse().find((l) => hitTestLayer(l, pt.x, pt.y));
    if (hit) {
      if (useEditorStore.getState().selectedMarkupId === hit.id) {
        setSelectedMarkupId(null);
      }
      commitParams((p) => ({ ...p, markup: p.markup.filter((l) => l.id !== hit.id) }));
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNorm(e);

    if (markupTool === "eraser") {
      beginHistoryBatch();
      setErasing(true);
      eraseAt(pt);
      return;
    }

    if (markupTool === "select") {
      const hit = [...present.markup].reverse().find((l) => hitTestLayer(l, pt.x, pt.y));
      setSelectedMarkupId(hit?.id ?? null);
      if (hit) {
        beginHistoryBatch();
        dragMoveRef.current = { id: hit.id, lastX: pt.x, lastY: pt.y };
      }
      return;
    }

    if (markupTool === "text") {
      const id = `mk-${Date.now()}`;
      const label = "Catatan";
      const newLayer: MarkupLayer = {
        id,
        kind: "text",
        color: markupColor,
        strokeWidth: markupStrokeWidth,
        opacity: markupOpacity,
        x: Math.min(0.85, pt.x),
        y: Math.min(0.9, pt.y),
        width: Math.max(0.08, (label.length * markupFontSize * 0.62) / 1280),
        height: Math.max(0.04, (markupFontSize * 1.25) / 800),
        points: [],
        text: label,
        fontSize: markupFontSize,
      };
      commitParams((p) => ({ ...p, markup: [...p.markup, newLayer] }));
      setSelectedMarkupId(id);
      return;
    }

    beginHistoryBatch();
    const id = `mk-${Date.now()}`;
    const kind: MarkupKind = markupTool;
    const isStroke = kind === "pen" || kind === "highlighter";
    const newLayer: MarkupLayer = {
      id,
      kind,
      color: markupColor,
      strokeWidth: kind === "highlighter" ? markupStrokeWidth * 2.5 : markupStrokeWidth,
      opacity: kind === "highlighter" ? Math.min(0.5, markupOpacity * 0.5) : markupOpacity,
      x: pt.x,
      y: pt.y,
      width: 0,
      height: 0,
      points: isStroke ? [pt] : [],
    };
    setActiveLayerId(id);
    setSelectedMarkupId(id);
    commitParams((p) => ({ ...p, markup: [...p.markup, newLayer] }));
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const pt = toNorm(e);
    if (erasing) {
      eraseAt(pt);
      return;
    }
    if (dragMoveRef.current) {
      const { id, lastX, lastY } = dragMoveRef.current;
      const dx = pt.x - lastX;
      const dy = pt.y - lastY;
      dragMoveRef.current = { id, lastX: pt.x, lastY: pt.y };
      commitParams((p) => ({
        ...p,
        markup: p.markup.map((l) =>
          l.id !== id
            ? l
            : {
                ...l,
                x: l.x + dx,
                y: l.y + dy,
                points: l.points.map((p0) => ({ x: p0.x + dx, y: p0.y + dy })),
              },
        ),
      }));
      return;
    }

    if (!activeLayerId) return;
    commitParams((p) => ({
      ...p,
      markup: p.markup.map((l) => {
        if (l.id !== activeLayerId) return l;
        if (l.kind === "pen" || l.kind === "highlighter") {
          return { ...l, points: [...l.points, pt] };
        }
        return { ...l, width: pt.x - l.x, height: pt.y - l.y };
      }),
    }));
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setActiveLayerId(null);
    setErasing(false);
    dragMoveRef.current = null;
    endHistoryBatch();
  };

  return (
    <div
      ref={wrapRef}
      data-testid="markup-overlay"
      data-selected-layer={selectedMarkupId ?? ""}
      style={{
        position: "absolute",
        inset: 0,
        cursor: markupTool === "select" ? "move" : markupTool === "text" ? "text" : "crosshair",
        touchAction: "none",
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onLostPointerCapture={handlePointerUp}
    />
  );
}
