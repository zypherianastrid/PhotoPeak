import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { cx, isActivateKey } from "./utils/keyboard";
import styles from "./Tabs.module.css";

export interface TabItem<T extends string = string> {
  readonly id: T;
  readonly label: string;
  readonly content: ReactNode;
  readonly testId?: string;
  readonly panelTestId?: string;
}

export interface TabsProps<T extends string = string> {
  value: T;
  onValueChange: (value: T) => void;
  items: ReadonlyArray<TabItem<T>>;
  ariaLabel?: string;
  className?: string;
}

export function Tabs<T extends string = string>({
  value,
  onValueChange,
  items,
  ariaLabel = "Tab navigasi",
  className,
}: TabsProps<T>) {
  const tabRefs = useRef<Array<HTMLDivElement | null>>([]);
  const activeItem = items.find((i) => i.id === value) ?? items[0];

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>, idx: number, id: T) => {
    if (isActivateKey(e.key)) {
      e.preventDefault();
      onValueChange(id);
      return;
    }
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const delta = e.key === "ArrowRight" ? 1 : -1;
      const nextIdx = (idx + delta + items.length) % items.length;
      const next = items[nextIdx];
      if (next) {
        onValueChange(next.id);
        tabRefs.current[nextIdx]?.focus();
      }
    }
  };

  return (
    <div className={cx(styles.tabsRoot, className)}>
      <div role="tablist" aria-label={ariaLabel} className={styles.tabList}>
        {items.map((item, idx) => {
          const selected = item.id === value;
          return (
            <div
              key={item.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              role="tab"
              tabIndex={selected ? 0 : -1}
              aria-selected={selected}
              data-testid={item.testId}
              className={cx(styles.tab, selected && styles.tabActive)}
              onClick={() => onValueChange(item.id)}
              onKeyDown={(e) => handleKeyDown(e, idx, item.id)}
            >
              {item.label}
            </div>
          );
        })}
      </div>
      {activeItem ? (
        <div
          key={activeItem.id}
          role="tabpanel"
          data-testid={activeItem.panelTestId}
          className={styles.panel}
        >
          {activeItem.content}
        </div>
      ) : null}
    </div>
  );
}

export interface SegmentedOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
  readonly testId?: string;
}

export interface SegmentedControlProps<T extends string = string> {
  value: T;
  onValueChange: (value: T) => void;
  options: ReadonlyArray<SegmentedOption<T>>;
  ariaLabel: string;
  className?: string;
  testId?: string;
}

export function SegmentedControl<T extends string = string>({
  value,
  onValueChange,
  options,
  ariaLabel,
  className,
  testId,
}: SegmentedControlProps<T>) {
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>, idx: number, val: T) => {
    if (isActivateKey(e.key)) {
      e.preventDefault();
      onValueChange(val);
      return;
    }
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const delta = e.key === "ArrowRight" ? 1 : -1;
      const nextIdx = (idx + delta + options.length) % options.length;
      const next = options[nextIdx];
      if (next) {
        onValueChange(next.value);
        itemRefs.current[nextIdx]?.focus();
      }
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      data-testid={testId}
      className={cx(styles.segmented, className)}
    >
      {options.map((opt, idx) => {
        const checked = opt.value === value;
        return (
          <div
            key={opt.value}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            role="radio"
            tabIndex={checked ? 0 : -1}
            aria-checked={checked}
            data-testid={opt.testId}
            className={cx(styles.segItem, checked && styles.segItemActive)}
            onClick={() => onValueChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(e, idx, opt.value)}
          >
            {opt.label}
          </div>
        );
      })}
    </div>
  );
}
