import { cx } from "./utils/keyboard";
import styles from "./Skeleton.module.css";

export interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  aspectRatio?: string;
  radius?: "sm" | "md" | "lg" | "full";
  className?: string;
  testId?: string;
}

export function Skeleton({
  width = "100%",
  height = 16,
  aspectRatio,
  radius = "md",
  className,
  testId,
}: SkeletonProps) {
  const borderRadius =
    radius === "full"
      ? "var(--radius-full)"
      : radius === "lg"
        ? "var(--radius-lg)"
        : radius === "sm"
          ? "var(--radius-sm)"
          : "var(--radius-md)";

  return (
    <div
      aria-hidden="true"
      data-testid={testId}
      className={cx(styles.skeleton, className)}
      style={{
        width,
        height: aspectRatio ? undefined : height,
        aspectRatio,
        borderRadius,
      }}
    />
  );
}
