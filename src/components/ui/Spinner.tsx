import { cx } from "./utils/keyboard";
import styles from "./Spinner.module.css";

export interface SpinnerProps {
  size?: number;
  label?: string;
  className?: string;
  testId?: string;
}

export function Spinner({ size = 18, label = "Memuat", className, testId }: SpinnerProps) {
  return (
    <div
      role="status"
      aria-label={label}
      data-testid={testId}
      className={cx(styles.spinner, className)}
    >
      <svg className={styles.svg} width={size} height={size} viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="6.5" fill="none" stroke="var(--color-bg-track)" strokeWidth="2" />
        <path
          d="M9 2.5A6.5 6.5 0 0115.5 9"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
