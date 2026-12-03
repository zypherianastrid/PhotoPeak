import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { clamp, cx } from "./utils/keyboard";
import styles from "./ScrollArea.module.css";

export interface ScrollAreaProps {
  children: ReactNode;
  maxHeight?: number | string;
  className?: string | undefined;
  testId?: string;
}

export function ScrollArea({ children, maxHeight, className, testId }: ScrollAreaProps) {
  const viewRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [thumbHeight, setThumbHeight] = useState(0);
  const [thumbTop, setThumbTop] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dragStartY = useRef(0);
  const dragStartScrollTop = useRef(0);

  const syncMetrics = useCallback(() => {
    const view = viewRef.current;
    if (!view) return;
    const { scrollHeight, clientHeight, scrollTop } = view;
    if (scrollHeight <= clientHeight + 1) {
      setThumbHeight(0);
      return;
    }
    const trackH = Math.max(1, clientHeight - 8);
    const ratio = clientHeight / scrollHeight;
    const h = clamp(ratio * trackH, 24, trackH);
    const maxScroll = Math.max(1, scrollHeight - clientHeight);
    const top = (scrollTop / maxScroll) * (trackH - h);
    setThumbHeight(h);
    setThumbTop(top);
  }, []);

  useEffect(() => {
    syncMetrics();
    const view = viewRef.current;
    if (!view || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(syncMetrics);
    ro.observe(view);
    return () => ro.disconnect();
  }, [syncMetrics, children]);

  const handleThumbDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartY.current = e.clientY;
    dragStartScrollTop.current = viewRef.current?.scrollTop ?? 0;
  };

  const handleThumbMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const view = viewRef.current;
    const track = trackRef.current;
    if (!view || !track) return;
    const trackH = Math.max(1, track.clientHeight - thumbHeight);
    const maxScroll = Math.max(1, view.scrollHeight - view.clientHeight);
    const deltaY = e.clientY - dragStartY.current;
    view.scrollTop = dragStartScrollTop.current + (deltaY / trackH) * maxScroll;
  };

  const handleThumbUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  };

  return (
    <div
      data-testid={testId}
      className={cx(styles.root, className)}
      style={maxHeight !== undefined ? { maxHeight, height: maxHeight } : undefined}
    >
      <div ref={viewRef} className={styles.viewport} onScroll={syncMetrics}>
        {children}
      </div>
      {thumbHeight > 0 ? (
        <div ref={trackRef} className={cx(styles.track, dragging && styles.trackDragging)}>
          <div
            className={styles.thumb}
            style={{ height: thumbHeight, top: thumbTop }}
            onPointerDown={handleThumbDown}
            onPointerMove={handleThumbMove}
            onPointerUp={handleThumbUp}
          />
        </div>
      ) : null}
    </div>
  );
}
