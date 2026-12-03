import { cx, onActivateKey } from "./utils/keyboard";
import styles from "./Checkbox.module.css";

export type CheckedState = boolean | "indeterminate";

export interface CheckboxProps {
  checked: CheckedState;
  onCheckedChange: (next: boolean) => void;
  label?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  testId?: string;
}

export function Checkbox({
  checked,
  onCheckedChange,
  label,
  ariaLabel,
  disabled = false,
  className,
  testId,
}: CheckboxProps) {
  const isChecked = checked === true;
  const isIndeterminate = checked === "indeterminate";
  const toggle = () => {
    if (!disabled) onCheckedChange(!isChecked);
  };

  return (
    <div
      role="checkbox"
      tabIndex={disabled ? -1 : 0}
      aria-checked={isIndeterminate ? "mixed" : isChecked}
      aria-label={ariaLabel ?? label}
      aria-disabled={disabled}
      data-testid={testId}
      className={cx(styles.wrapper, disabled && styles.disabled, className)}
      onClick={toggle}
      onKeyDown={onActivateKey(toggle, disabled)}
    >
      <div className={cx(styles.box, (isChecked || isIndeterminate) && styles.checked)}>
        {isIndeterminate ? (
          <svg className={styles.glyph} viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2.5 6h7" />
          </svg>
        ) : isChecked ? (
          <svg className={styles.glyph} viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2.5 6.2L5 8.7L9.5 3.5" />
          </svg>
        ) : null}
      </div>
      {label ? <span className={styles.label}>{label}</span> : null}
    </div>
  );
}
