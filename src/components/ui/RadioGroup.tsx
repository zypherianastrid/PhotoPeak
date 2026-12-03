import { useRef, type KeyboardEvent } from "react";
import { cx, isActivateKey } from "./utils/keyboard";
import styles from "./RadioGroup.module.css";

export interface RadioOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
  readonly disabled?: boolean;
  readonly testId?: string;
}

export interface RadioGroupProps<T extends string = string> {
  value: T;
  onValueChange: (value: T) => void;
  options: ReadonlyArray<RadioOption<T>>;
  orientation?: "horizontal" | "vertical";
  ariaLabel: string;
  className?: string;
  testId?: string;
}

export function RadioGroup<T extends string = string>({
  value,
  onValueChange,
  options,
  orientation = "horizontal",
  ariaLabel,
  className,
  testId,
}: RadioGroupProps<T>) {
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>, idx: number, opt: RadioOption<T>) => {
    if (opt.disabled) return;
    if (isActivateKey(e.key)) {
      e.preventDefault();
      onValueChange(opt.value);
      return;
    }

    const forward = e.key === "ArrowRight" || e.key === "ArrowDown";
    const backward = e.key === "ArrowLeft" || e.key === "ArrowUp";
    if (!forward && !backward) return;

    e.preventDefault();
    const step = forward ? 1 : -1;
    let cursor = idx;
    for (let i = 0; i < options.length; i++) {
      cursor = (cursor + step + options.length) % options.length;
      const candidate = options[cursor];
      if (candidate && !candidate.disabled) {
        onValueChange(candidate.value);
        itemRefs.current[cursor]?.focus();
        break;
      }
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-orientation={orientation}
      data-testid={testId}
      className={cx(styles.group, orientation === "vertical" && styles.vertical, className)}
    >
      {options.map((opt, idx) => {
        const selected = opt.value === value;
        return (
          <div
            key={opt.value}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            role="radio"
            tabIndex={opt.disabled ? -1 : selected ? 0 : -1}
            aria-checked={selected}
            aria-disabled={opt.disabled}
            data-testid={opt.testId}
            className={cx(styles.item, opt.disabled && styles.disabled)}
            onClick={() => {
              if (!opt.disabled) onValueChange(opt.value);
            }}
            onKeyDown={(e) => handleKeyDown(e, idx, opt)}
          >
            <div className={cx(styles.circle, selected && styles.circleSelected)}>
              <div className={styles.dot} />
            </div>
            <span>{opt.label}</span>
          </div>
        );
      })}
    </div>
  );
}
