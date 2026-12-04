import { useEffect, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import { Button, IconButton } from "../../components/ui";
import { resolvePhotoFullSrc } from "../../lib/ipc/libraryAdapter";
import { useLibraryStore } from "../../stores/libraryStore";
import { useSettingsStore } from "../../stores/settingsStore";
import styles from "./CompareView.module.css";

export function CompareView() {
  const photos = useLibraryStore((s) => s.photos);
  const comparePhotoIds = useSettingsStore((s) => s.comparePhotoIds);
  const closeCompare = useSettingsStore((s) => s.closeCompare);
  const openCompare = useSettingsStore((s) => s.openCompare);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeCompare();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeCompare]);

  if (!comparePhotoIds) return null;
  const leftPhoto = photos.find((p) => p.id === comparePhotoIds[0]) ?? photos[0];
  const rightPhoto = photos.find((p) => p.id === comparePhotoIds[1]) ?? photos[1] ?? leftPhoto;
  if (!leftPhoto || !rightPhoto) return null;

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    setZoom((z) => Math.min(6, Math.max(0.5, Number((z * factor).toFixed(2)))));
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setPan({
      x: dragStart.current.panX + (e.clientX - dragStart.current.x),
      y: dragStart.current.panY + (e.clientY - dragStart.current.y),
    });
  };

  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  };

  const transform = `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`;

  return (
    <div className={styles.root} data-testid="compare-view">
      <div className={styles.topbar}>
        <Button
          variant="ghost"
          icon="chevron-left"
          testId="compare-back-btn"
          onClick={closeCompare}
        >
          Kembali
        </Button>
        <div className={styles.title}>
          Bandingkan: {leftPhoto.fileName} vs {rightPhoto.fileName}
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon="compare"
          onClick={() => openCompare([rightPhoto.id, leftPhoto.id])}
        >
          Tukar posisi
        </Button>
        <IconButton
          icon="minus"
          size="sm"
          ariaLabel="Perkecil zoom"
          onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
        />
        <span data-testid="compare-zoom-label">{Math.round(zoom * 100)}%</span>
        <IconButton
          icon="plus"
          size="sm"
          ariaLabel="Perbesar zoom"
          testId="compare-zoom-in"
          onClick={() => setZoom((z) => Math.min(6, Number((z + 0.25).toFixed(2))))}
        />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
        >
          Reset
        </Button>
      </div>

      <div className={styles.grid}>
        <div
          className={styles.pane}
          data-testid="compare-pane-left"
          onWheel={handleWheel}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
        >
          <img
            src={resolvePhotoFullSrc(leftPhoto)}
            alt={leftPhoto.fileName}
            draggable={false}
            className={styles.img}
            style={{ transform }}
          />
          <div className={styles.badge}>
            {leftPhoto.fileName} · {leftPhoto.width} × {leftPhoto.height}
          </div>
        </div>

        <div
          className={styles.pane}
          data-testid="compare-pane-right"
          onWheel={handleWheel}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
        >
          <img
            src={resolvePhotoFullSrc(rightPhoto)}
            alt={rightPhoto.fileName}
            draggable={false}
            className={styles.img}
            style={{ transform }}
          />
          <div className={styles.badge}>
            {rightPhoto.fileName} · {rightPhoto.width} × {rightPhoto.height}
          </div>
        </div>
      </div>
    </div>
  );
}
