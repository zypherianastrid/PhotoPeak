import type { ReactNode } from "react";
import { cx } from "./utils/keyboard";
import styles from "./Badge.module.css";

export type BadgeVariant = "default" | "accent" | "success" | "warning" | "danger";

export interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
  testId?: string;
}

export function Badge({ children, variant = "default", className, testId }: BadgeProps) {
  return (
    <span data-testid={testId} className={cx(styles.badge, styles[variant], className)}>
      {children}
    </span>
  );
}
