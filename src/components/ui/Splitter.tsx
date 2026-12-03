import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { clamp, cx, useControllableState } from "./utils/keyboard";
import styles from "./Splitter.module.css";

export interface SplitterProps {
  first: ReactNode;
  second: ReactNode;
  orientation?: "horizontal" | "vertical";
  size?: number;
  defaultSize?: number;
  onSizeChange?: (pct: number) => void;
  min?: number;
  max?: number;
  className?: string;
  handleTestId?: string;
}

export function Splitter({
  first,
  second,
  orientation = "horizontal",
  size: controlledSize,
  defaultSize = 40,
  onSizeChange,
  min = 20,
  max = 80,
  className,
  handleTestId,
}: SplitterProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useControllableState(controlledSize, defaultSize, onSizeChange);
  const [dragging, setDragging] = useState(false);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = rootRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio =
      orientation === "horizontal"
        ? ((clientX - rect.left) / Math.max(1, rect.width)) * 100
        : ((clientY - rect.top) / Math.max(1, rect.height)) * 100;
    setSize(Math.round(clamp(ratio, min, max)));
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const incKey = orientation === "horizontal" ? "ArrowRight" : "ArrowDown";
    const decKey = orientation === "horizontal" ? "ArrowLeft" : "ArrowUp";
    if (e.key === incKey) {
      e.preventDefault();
      setSize(clamp(size + 2, min, max));
    } else if (e.key === decKey) {
      e.preventDefault();
      setSize(clamp(size - 2, min, max));
    } else if (e.key === "Home") {
      e.preventDefault();
      setSize(min);
    } else if (e.key === "End") {
      e.preventDefault();
      setSize(max);
    }
  };

  return (
    <div
      ref={rootRef}
      className={cx(styles.root, orientation === "vertical" && styles.vertical, className)}
    >
      <div
        className={styles.pane}
        style={orientation === "horizontal" ? { width: `${size}%` } : { height: `${size}%` }}
      >
        {first}
      </div>

      <div
        role="separator"
        tabIndex={0}
        aria-orientation={orientation === "horizontal" ? "vertical" : "horizontal"}
        aria-label="Pembatas panel"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={size}
        data-testid={handleTestId}
        className={cx(styles.handle, dragging && styles.handleActive)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={() => setSize(defaultSize)}
        onKeyDown={handleKeyDown}
      >
        <div className={styles.handleBar} />
      </div>

      <div className={styles.paneSecond}>{second}</div>
    </div>
  );
}
