import { useId, useState, type ReactNode } from "react";
import { cx } from "./utils/keyboard";
import styles from "./Tooltip.module.css";

export interface TooltipProps {
  content: string;
  children: ReactNode;
  className?: string;
}

export function Tooltip({ content, children, className }: TooltipProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);

  return (
    <div
      className={cx(styles.wrap, className)}
      aria-describedby={visible ? id : undefined}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible ? (
        <div id={id} role="tooltip" className={styles.bubble}>
          {content}
        </div>
      ) : null}
    </div>
  );
}
