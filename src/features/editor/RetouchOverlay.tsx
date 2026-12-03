import type { PointerEvent } from "react";
import { useEditorStore } from "../../stores/editorStore";

export function RetouchOverlay() {
  const retouchTool = useEditorStore((s) => s.retouchTool);
  const retouchRadius = useEditorStore((s) => s.retouchRadius);
  const cloneSource = useEditorStore((s) => s.cloneSource);
  const setCloneSource = useEditorStore((s) => s.setCloneSource);
  const commitParams = useEditorStore((s) => s.commitParams);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height)));

    if (retouchTool === "clone" && e.altKey) {
      setCloneSource({ x, y });
      return;
    }

    commitParams((p) => ({
      ...p,
      retouch: [
        ...p.retouch,
        {
          id: `rt-${Date.now()}`,
          kind: retouchTool,
          x,
          y,
          radius: retouchRadius,
          ...(cloneSource ? { sourceX: cloneSource.x, sourceY: cloneSource.y } : {}),
        },
      ],
    }));
  };

  return (
    <div
      data-testid="retouch-overlay"
      style={{ position: "absolute", inset: 0, cursor: "crosshair" }}
      onPointerDown={handlePointerDown}
    />
  );
}
