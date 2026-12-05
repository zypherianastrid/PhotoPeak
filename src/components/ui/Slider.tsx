import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, cx } from "./utils/keyboard";
import styles from "./Slider.module.css";

function roundStep(value: number, step: number, min: number): number {
  const precision = (step.toString().split(".")[1] ?? "").length;
  const snapped = Math.round((value - min) / step) * step + min;
  return Number(snapped.toFixed(precision));
}

function applySnap(value: number, snapPoints: readonly number[] | undefined, span: number): number {
  if (!snapPoints || snapPoints.length === 0) return value;
  const threshold = span * 0.025;
  for (const pt of snapPoints) {
    if (Math.abs(value - pt) <= threshold) return pt;
  }
  return value;
}

export interface SliderProps {
  value: number;
  onValueChange: (value: number) => void;
  onDragStateChange?: (dragging: boolean) => void;
  min?: number;
  max?: number;
  step?: number;
  defaultValue?: number;
  label?: string;
  ariaLabel?: string;
  formatValue?: (value: number) => string;
  origin?: "start" | "center";
  snapPoints?: readonly number[];
  disabled?: boolean;
  className?: string;
  testId?: string;
}

export function Slider({
  value,
  onValueChange,
  onDragStateChange,
  min = 0,
  max = 100,
  step = 1,
  defaultValue,
  label,
  ariaLabel,
  formatValue,
  origin = "start",
  snapPoints,
  disabled = false,
  className,
  testId,
}: SliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const span = Math.max(0.0001, max - min);
  const pct = clamp(((value - min) / span) * 100, 0, 100);
  const resetTarget = defaultValue ?? (min < 0 && max > 0 ? 0 : min);

  const commitFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el || disabled) return;
      const rect = el.getBoundingClientRect();
      const ratio = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      const raw = min + ratio * span;
      const stepped = clamp(roundStep(raw, step, min), min, max);
      const finalVal = applySnap(stepped, snapPoints, span);
      onValueChange(finalVal);
    },
    [disabled, max, min, onValueChange, snapPoints, span, step],
  );

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    onDragStateChange?.(true);
    commitFromClientX(e.clientX);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled) return;
    commitFromClientX(e.clientX);
  };

  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
    onDragStateChange?.(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next = value + step;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = value - step;
    else if (e.key === "PageUp") next = value + step * 10;
    else if (e.key === "PageDown") next = value - step * 10;
    else if (e.key === "Home") next = min;
    else if (e.key === "End") next = max;

    if (next !== null) {
      e.preventDefault();
      onValueChange(clamp(roundStep(next, step, min), min, max));
    }
  };

  const handleDoubleClick = () => {
    if (!disabled) onValueChange(resetTarget);
  };

  const fillStyle =
    origin === "center"
      ? {
          left: `${Math.min(50, pct)}%`,
          width: `${Math.abs(pct - 50)}%`,
        }
      : {
          left: "0%",
          width: `${pct}%`,
        };

  const displayText = formatValue ? formatValue(value) : String(value);

  return (
    <div className={cx(styles.container, className)}>
      {label ? (
        <div className={styles.header}>
          <span className={styles.label}>{label}</span>
          <span className={styles.valueText}>{displayText}</span>
        </div>
      ) : null}

      <div
        ref={trackRef}
        className={cx(styles.trackWrap, disabled && styles.disabled)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onLostPointerCapture={endDrag}
        onDoubleClick={handleDoubleClick}
      >
        <div className={styles.track}>
          {snapPoints?.map((pt) => (
            <div
              key={pt}
              className={styles.snapTick}
              style={{ left: `${clamp(((pt - min) / span) * 100, 0, 100)}%` }}
            />
          ))}
          <div className={styles.fill} style={fillStyle} />
          <div
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={ariaLabel ?? label ?? "Slider"}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={value}
            aria-disabled={disabled}
            data-testid={testId}
            className={cx(styles.thumb, dragging && styles.thumbDragging)}
            style={{ left: `${pct}%` }}
            onKeyDown={handleKeyDown}
          />
        </div>
      </div>
    </div>
  );
}

export interface RangeSliderProps {
  value: readonly [number, number];
  onValueChange: (value: readonly [number, number]) => void;
  min?: number;
  max?: number;
  step?: number;
  defaultValue?: readonly [number, number];
  label?: string;
  formatValue?: (value: readonly [number, number]) => string;
  disabled?: boolean;
  className?: string;
  minTestId?: string;
  maxTestId?: string;
}

export function RangeSlider({
  value,
  onValueChange,
  min = 0,
  max = 100,
  step = 1,
  defaultValue,
  label,
  formatValue,
  disabled = false,
  className,
  minTestId,
  maxTestId,
}: RangeSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeThumb, setActiveThumb] = useState<0 | 1 | null>(null);

  const [low, high] = value;
  const span = Math.max(0.0001, max - min);
  const lowPct = clamp(((low - min) / span) * 100, 0, 100);
  const highPct = clamp(((high - min) / span) * 100, 0, 100);

  const valueFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return low;
      const rect = el.getBoundingClientRect();
      const ratio = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      return clamp(roundStep(min + ratio * span, step, min), min, max);
    },
    [low, max, min, span, step],
  );

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const v = valueFromClientX(e.clientX);
    const thumbIdx: 0 | 1 = Math.abs(v - low) <= Math.abs(v - high) ? 0 : 1;
    setActiveThumb(thumbIdx);
    if (thumbIdx === 0) {
      onValueChange([Math.min(v, high), high]);
    } else {
      onValueChange([low, Math.max(v, low)]);
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (activeThumb === null || disabled) return;
    const v = valueFromClientX(e.clientX);
    if (activeThumb === 0) {
      onValueChange([Math.min(v, high), high]);
    } else {
      onValueChange([low, Math.max(v, low)]);
    }
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (activeThumb === null) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setActiveThumb(null);
  };

  const handleThumbKey = (thumbIdx: 0 | 1) => (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const current = thumbIdx === 0 ? low : high;
    let delta = 0;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") delta = step;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") delta = -step;
    else if (e.key === "PageUp") delta = step * 10;
    else if (e.key === "PageDown") delta = -step * 10;
    if (delta === 0) return;

    e.preventDefault();
    const next = roundStep(current + delta, step, min);
    if (thumbIdx === 0) {
      onValueChange([clamp(next, min, high), high]);
    } else {
      onValueChange([low, clamp(next, low, max)]);
    }
  };

  const displayText = formatValue ? formatValue(value) : `${low} – ${high}`;

  return (
    <div className={cx(styles.container, className)}>
      {label ? (
        <div className={styles.header}>
          <span className={styles.label}>{label}</span>
          <span className={styles.valueText}>{displayText}</span>
        </div>
      ) : null}

      <div
        ref={trackRef}
        className={cx(styles.trackWrap, disabled && styles.disabled)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={() => {
          if (!disabled && defaultValue) onValueChange(defaultValue);
        }}
      >
        <div className={styles.track}>
          <div
            className={styles.fill}
            style={{ left: `${lowPct}%`, width: `${Math.max(0, highPct - lowPct)}%` }}
          />
          <div
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={`${label ?? "Rentang"} minimum`}
            aria-valuemin={min}
            aria-valuemax={high}
            aria-valuenow={low}
            data-testid={minTestId}
            className={cx(styles.thumb, activeThumb === 0 && styles.thumbDragging)}
            style={{ left: `${lowPct}%` }}
            onKeyDown={handleThumbKey(0)}
          />
          <div
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={`${label ?? "Rentang"} maksimum`}
            aria-valuemin={low}
            aria-valuemax={max}
            aria-valuenow={high}
            data-testid={maxTestId}
            className={cx(styles.thumb, activeThumb === 1 && styles.thumbDragging)}
            style={{ left: `${highPct}%` }}
            onKeyDown={handleThumbKey(1)}
          />
        </div>
      </div>
    </div>
  );
}
