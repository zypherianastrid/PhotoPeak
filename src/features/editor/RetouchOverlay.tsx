import { useRef, useState, type PointerEvent } from "react";
import { useEditorStore } from "../../stores/editorStore";
import { useToastStore } from "../../stores/toastStore";

export function RetouchOverlay() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const retouchTool = useEditorStore((s) => s.retouchTool);
  const retouchRadius = useEditorStore((s) => s.retouchRadius);
  const cloneSource = useEditorStore((s) => s.cloneSource);
  const setCloneSource = useEditorStore((s) => s.setCloneSource);
  const commitParams = useEditorStore((s) => s.commitParams);
  const beginHistoryBatch = useEditorStore((s) => s.beginHistoryBatch);
  const endHistoryBatch = useEditorStore((s) => s.endHistoryBatch);
  const pushToast = useToastStore((s) => s.push);

  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const [boxDims, setBoxDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const paintingRef = useRef<{
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
  } | null>(null);

  const toNorm = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setBoxDims({ w: rect.width, h: rect.height });
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const addOp = (x: number, y: number, offsetDx = 0, offsetDy = 0) => {
    commitParams((p) => ({
      ...p,
      retouch: [
        ...p.retouch,
        {
          id: `rt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind: retouchTool,
          x,
          y,
          radius: retouchRadius,
          ...(retouchTool === "clone" && cloneSource
            ? {
                sourceX: Math.min(1, Math.max(0, cloneSource.x + offsetDx)),
                sourceY: Math.min(1, Math.max(0, cloneSource.y + offsetDy)),
              }
            : {}),
        },
      ],
    }));
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const pt = toNorm(e);
    setHoverPos(pt);

    if (retouchTool === "clone" && e.altKey) {
      setCloneSource(pt);
      return;
    }

    if (retouchTool === "clone" && !cloneSource) {
      pushToast({
        title: "Tahan Alt + Klik pada gambar untuk memilih titik sumber Clone terlebih dahulu",
        tone: "info",
      });
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    beginHistoryBatch();
    paintingRef.current = { startX: pt.x, startY: pt.y, lastX: pt.x, lastY: pt.y };
    addOp(pt.x, pt.y);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const pt = toNorm(e);
    setHoverPos(pt);
    if (!paintingRef.current) return;
    const dist = Math.hypot(pt.x - paintingRef.current.lastX, pt.y - paintingRef.current.lastY);
    if (dist >= Math.max(0.012, retouchRadius * 0.45)) {
      const dx = pt.x - paintingRef.current.startX;
      const dy = pt.y - paintingRef.current.startY;
      paintingRef.current = { ...paintingRef.current, lastX: pt.x, lastY: pt.y };
      addOp(pt.x, pt.y, dx, dy);
    }
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (paintingRef.current) {
      paintingRef.current = null;
      endHistoryBatch();
    }
  };

  const brushPx = Math.max(10, Math.round(retouchRadius * 2 * Math.max(boxDims.w, boxDims.h, 300)));

  return (
    <div
      ref={wrapRef}
      data-testid="retouch-overlay"
      style={{ position: "absolute", inset: 0, cursor: "crosshair", touchAction: "none" }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onLostPointerCapture={handlePointerUp}
      onPointerLeave={() => setHoverPos(null)}
    >
      {cloneSource ? (
        <div
          data-testid="retouch-clone-source-marker"
          style={{
            position: "absolute",
            left: `${cloneSource.x * 100}%`,
            top: `${cloneSource.y * 100}%`,
            width: 18,
            height: 18,
            marginLeft: -9,
            marginTop: -9,
            borderRadius: "50%",
            border: "2px solid #4C8DFF",
            boxShadow: "0 0 0 1px rgba(0,0,0,0.7)",
            pointerEvents: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#FFFFFF",
            fontSize: 12,
            fontWeight: 700,
            lineHeight: 1,
          }}
        >
          +
        </div>
      ) : null}

      {hoverPos ? (
        <div
          data-testid="retouch-brush-cursor"
          style={{
            position: "absolute",
            left: `${hoverPos.x * 100}%`,
            top: `${hoverPos.y * 100}%`,
            width: brushPx,
            height: brushPx,
            marginLeft: -brushPx / 2,
            marginTop: -brushPx / 2,
            borderRadius: "50%",
            border: "1.5px solid rgba(255,255,255,0.92)",
            boxShadow: "0 0 0 1px rgba(0,0,0,0.65)",
            pointerEvents: "none",
          }}
        />
      ) : null}
    </div>
  );
}
