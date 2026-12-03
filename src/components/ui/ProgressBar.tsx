import { clamp, cx } from "./utils/keyboard";
import styles from "./ProgressBar.module.css";

export interface ProgressBarProps {
  value?: number;
  max?: number;
  indeterminate?: boolean;
  ariaLabel?: string;
  className?: string;
  testId?: string;
}

export function ProgressBar({
  value = 0,
  max = 100,
  indeterminate = false,
  ariaLabel = "Progres",
  className,
  testId,
}: ProgressBarProps) {
  const pct = indeterminate ? undefined : clamp((value / Math.max(1, max)) * 100, 0, 100);

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={indeterminate ? undefined : value}
      data-testid={testId}
      className={cx(styles.track, className)}
    >
      <div
        className={cx(styles.fill, indeterminate && styles.indeterminate)}
        style={pct !== undefined ? { width: `${pct}%` } : undefined}
      />
    </div>
  );
}
