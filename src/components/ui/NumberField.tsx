import type { KeyboardEvent } from "react";
import { Icon } from "./Icon";
import { clamp, cx, onActivateKey } from "./utils/keyboard";
import styles from "./NumberField.module.css";

export interface NumberFieldProps {
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  testId?: string;
  decTestId?: string;
  incTestId?: string;
  valueTestId?: string;
}

export function NumberField({
  value,
  onValueChange,
  min = Number.MIN_SAFE_INTEGER,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  suffix,
  ariaLabel = "Angka",
  disabled = false,
  className,
  testId,
  decTestId,
  incTestId,
  valueTestId,
}: NumberFieldProps) {
  const canDec = !disabled && value > min;
  const canInc = !disabled && value < max;

  const commit = (next: number) => {
    const precision = (step.toString().split(".")[1] ?? "").length;
    const clamped = clamp(next, min, max);
    onValueChange(Number(clamped.toFixed(precision)));
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      commit(value + step);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      commit(value - step);
    } else if (e.key === "PageUp") {
      e.preventDefault();
      commit(value + step * 10);
    } else if (e.key === "PageDown") {
      e.preventDefault();
      commit(value - step * 10);
    } else if (e.key === "Home" && Number.isFinite(min) && min > Number.MIN_SAFE_INTEGER) {
      e.preventDefault();
      commit(min);
    } else if (e.key === "End" && Number.isFinite(max) && max < Number.MAX_SAFE_INTEGER) {
      e.preventDefault();
      commit(max);
    }
  };

  return (
    <div data-testid={testId} className={cx(styles.field, disabled && styles.disabled, className)}>
      <div
        role="button"
        tabIndex={canDec ? 0 : -1}
        aria-label={`Kurangi ${ariaLabel}`}
        aria-disabled={!canDec}
        data-testid={decTestId}
        className={cx(styles.stepBtn, !canDec && styles.stepDisabled)}
        onClick={() => canDec && commit(value - step)}
        onKeyDown={onActivateKey(() => commit(value - step), !canDec)}
      >
        <Icon name="minus" size={14} />
      </div>

      <div
        role="spinbutton"
        tabIndex={disabled ? -1 : 0}
        aria-label={ariaLabel}
        aria-valuemin={min > Number.MIN_SAFE_INTEGER ? min : undefined}
        aria-valuemax={max < Number.MAX_SAFE_INTEGER ? max : undefined}
        aria-valuenow={value}
        data-testid={valueTestId}
        className={styles.valueArea}
        onKeyDown={handleKeyDown}
      >
        <span>{value}</span>
        {suffix ? <span className={styles.suffix}>{suffix}</span> : null}
      </div>

      <div
        role="button"
        tabIndex={canInc ? 0 : -1}
        aria-label={`Tambah ${ariaLabel}`}
        aria-disabled={!canInc}
        data-testid={incTestId}
        className={cx(styles.stepBtn, !canInc && styles.stepDisabled)}
        onClick={() => canInc && commit(value + step)}
        onKeyDown={onActivateKey(() => commit(value + step), !canInc)}
      >
        <Icon name="plus" size={14} />
      </div>
    </div>
  );
}
