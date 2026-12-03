import { useCallback, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "./Icon";
import { cx, useOutsideClick } from "./utils/keyboard";
import styles from "./Select.module.css";

export interface SelectOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
  readonly disabled?: boolean;
  readonly testId?: string;
}

export interface SelectProps<T extends string = string> {
  value: T;
  onValueChange: (value: T) => void;
  options: ReadonlyArray<SelectOption<T>>;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  triggerTestId?: string;
  listboxTestId?: string;
}

export function Select<T extends string = string>({
  value,
  onValueChange,
  options,
  placeholder = "Pilih...",
  ariaLabel = "Pilih opsi",
  disabled = false,
  className,
  triggerTestId,
  listboxTestId,
}: SelectProps<T>) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [focusIdx, setFocusIdx] = useState(() =>
    Math.max(
      0,
      options.findIndex((o) => o.value === value),
    ),
  );

  const close = useCallback(() => setOpen(false), []);
  useOutsideClick([wrapRef], open, close);

  const selectedOption = options.find((o) => o.value === value);

  const selectIndex = (idx: number) => {
    const opt = options[idx];
    if (!opt || opt.disabled) return;
    onValueChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      return;
    }

    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        selectIndex(focusIdx);
      }
      return;
    }

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const delta = e.key === "ArrowDown" ? 1 : -1;
      setFocusIdx((prev) => (prev + delta + options.length) % options.length);
    }
  };

  return (
    <div ref={wrapRef} className={cx(styles.wrapper, className)}>
      <div
        ref={triggerRef}
        role="combobox"
        tabIndex={disabled ? -1 : 0}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        aria-disabled={disabled}
        data-testid={triggerTestId}
        className={cx(styles.trigger, disabled && styles.disabled)}
        onClick={() => {
          if (!disabled) setOpen((o) => !o);
        }}
        onKeyDown={handleKeyDown}
      >
        <span>{selectedOption?.label ?? placeholder}</span>
        <Icon
          name="chevron-down"
          size={16}
          className={cx(styles.chevron, open && styles.chevronOpen)}
        />
      </div>

      {open ? (
        <div
          role="listbox"
          aria-label={ariaLabel}
          data-testid={listboxTestId}
          className={styles.listbox}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isFocused = idx === focusIdx;
            return (
              <div
                key={opt.value}
                role="option"
                aria-selected={isSelected}
                aria-disabled={opt.disabled}
                data-testid={opt.testId}
                className={cx(
                  styles.option,
                  isFocused && styles.optionFocused,
                  isSelected && styles.optionSelected,
                  opt.disabled && styles.disabled,
                )}
                onMouseEnter={() => setFocusIdx(idx)}
                onClick={() => selectIndex(idx)}
              >
                <span>{opt.label}</span>
                {isSelected ? <Icon name="check" size={15} /> : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
