import { cx, onActivateKey } from "./utils/keyboard";
import styles from "./Switch.module.css";

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  testId?: string;
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  ariaLabel,
  disabled = false,
  className,
  testId,
}: SwitchProps) {
  const toggle = () => {
    if (!disabled) onCheckedChange(!checked);
  };

  return (
    <div
      role="switch"
      tabIndex={disabled ? -1 : 0}
      aria-checked={checked}
      aria-label={ariaLabel ?? label}
      aria-disabled={disabled}
      data-testid={testId}
      className={cx(styles.wrapper, disabled && styles.disabled, className)}
      onClick={toggle}
      onKeyDown={onActivateKey(toggle, disabled)}
    >
      <div className={cx(styles.track, checked && styles.trackOn)}>
        <div className={styles.thumb} />
      </div>
      {label ? <span className={styles.label}>{label}</span> : null}
    </div>
  );
}
