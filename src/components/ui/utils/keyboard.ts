import { useCallback, useEffect, useState, type KeyboardEvent, type RefObject } from "react";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function isActivateKey(key: string): boolean {
  return key === "Enter" || key === " ";
}

export function onActivateKey(action: () => void, disabled = false) {
  return (e: KeyboardEvent<HTMLElement>) => {
    if (disabled) return;
    if (isActivateKey(e.key)) {
      e.preventDefault();
      action();
    }
  };
}

export function useControllableState<T>(
  controlledValue: T | undefined,
  defaultValue: T,
  onChange?: (next: T) => void,
): readonly [T, (next: T) => void] {
  const [uncontrolledValue, setUncontrolledValue] = useState<T>(defaultValue);
  const isControlled = controlledValue !== undefined;
  const value = isControlled ? controlledValue : uncontrolledValue;

  const setValue = useCallback(
    (next: T) => {
      if (!isControlled) {
        setUncontrolledValue(next);
      }
      onChange?.(next);
    },
    [isControlled, onChange],
  );

  return [value, setValue] as const;
}

export function useOutsideClick(
  refs: ReadonlyArray<RefObject<HTMLElement | null>>,
  enabled: boolean,
  onOutside: () => void,
): void {
  useEffect(() => {
    if (!enabled) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof Node)) return;
      const inside = refs.some((r) => r.current?.contains(target));
      if (!inside) {
        onOutside();
      }
    };
    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [refs, enabled, onOutside]);
}
