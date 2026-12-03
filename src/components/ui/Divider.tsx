import { cx } from "./utils/keyboard";
import styles from "./Divider.module.css";

export interface DividerProps {
  orientation?: "horizontal" | "vertical";
  className?: string;
  testId?: string;
}

export function Divider({ orientation = "horizontal", className, testId }: DividerProps) {
  return (
    <div
      role="separator"
      aria-orientation={orientation}
      data-testid={testId}
      className={cx(orientation === "vertical" ? styles.vertical : styles.horizontal, className)}
    />
  );
}
