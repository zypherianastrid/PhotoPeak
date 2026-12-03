import { useRef, useState, type PointerEvent } from "react";
import { useEditorStore } from "../../stores/editorStore";
import type { CurvePoint, MarkupKind, MarkupLayer } from "./editTypes";

function hitTestLayer(layer: MarkupLayer, nx: number, ny: number): boolean {
  if (layer.kind === "pen" || layer.kind === "highlighter") {
    return layer.points.some((p) => Math.hypot(p.x - nx, p.y - ny) < 0.04);
  }
  const minX = Math.min(layer.x, layer.x + layer.width) - 0.03;
  const maxX = Math.max(layer.x, layer.x + layer.width) + 0.03;
  const minY = Math.min(layer.y, layer.y + layer.height) - 0.03;
  const maxY = Math.max(layer.y, layer.y + layer.height) + 0.03;
  return nx >= minX && nx <= maxX && ny >= minY && ny <= maxY;
}

export function MarkupOverlay() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const present = useEditorStore((s) => s.present);
  const markupTool = useEditorStore((s) => s.markupTool);
  const markupColor = useEditorStore((s) => s.markupColor);
  const markupStrokeWidth = useEditorStore((s) => s.markupStrokeWidth);
  const selectedMarkupId = useEditorStore((s) => s.selectedMarkupId);

  const commitParams = useEditorStore((s) => s.commitParams);
  const setSelectedMarkupId = useEditorStore((s) => s.setSelectedMarkupId);

  const [activeLayerId, setActiveLayerId] = useState<string | null>(null);
  const dragMoveRef = useRef<{ id: string; lastX: number; lastY: number } | null>(null);

  const toNorm = (e: PointerEvent<HTMLDivElement>): CurvePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNorm(e);

    if (markupTool === "eraser") {
      const hit = [...present.markup].reverse().find((l) => hitTestLayer(l, pt.x, pt.y));
      if (hit) {
        commitParams((p) => ({ ...p, markup: p.markup.filter((l) => l.id !== hit.id) }));
      }
      return;
    }

    if (markupTool === "select") {
      const hit = [...present.markup].reverse().find((l) => hitTestLayer(l, pt.x, pt.y));
      setSelectedMarkupId(hit?.id ?? null);
      if (hit) {
        dragMoveRef.current = { id: hit.id, lastX: pt.x, lastY: pt.y };
      }
      return;
    }

    if (markupTool === "text") return;

    const id = `mk-${Date.now()}`;
    const kind: MarkupKind = markupTool;
    const isStroke = kind === "pen" || kind === "highlighter";
    const newLayer: MarkupLayer = {
      id,
      kind,
      color: markupColor,
      strokeWidth: kind === "highlighter" ? markupStrokeWidth * 2.5 : markupStrokeWidth,
      opacity: kind === "highlighter" ? 0.42 : 1,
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
    if (dragMoveRef.current) {
      const { id, lastX, lastY } = dragMoveRef.current;
      const dx = pt.x - lastX;
      const dy = pt.y - lastY;
      dragMoveRef.current = { id, lastX: pt.x, lastY: pt.y };
      commitParams(
        (p) => ({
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
        }),
        false,
      );
      return;
    }

    if (!activeLayerId) return;
    commitParams(
      (p) => ({
        ...p,
        markup: p.markup.map((l) => {
          if (l.id !== activeLayerId) return l;
          if (l.kind === "pen" || l.kind === "highlighter") {
            return { ...l, points: [...l.points, pt] };
          }
          return { ...l, width: pt.x - l.x, height: pt.y - l.y };
        }),
      }),
      false,
    );
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setActiveLayerId(null);
    dragMoveRef.current = null;
  };

  return (
    <div
      ref={wrapRef}
      data-testid="markup-overlay"
      data-selected-layer={selectedMarkupId ?? ""}
      style={{
        position: "absolute",
        inset: 0,
        cursor: markupTool === "select" ? "move" : "crosshair",
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    />
  );
}
