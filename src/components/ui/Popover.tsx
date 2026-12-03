import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cx, useControllableState, useOutsideClick } from "./utils/keyboard";
import styles from "./Popover.module.css";

export interface PopoverProps {
  trigger: ReactNode;
  content: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: "left" | "right" | "center";
  placement?: "bottom" | "top" | "auto";
  triggerTestId?: string;
  contentTestId?: string;
  className?: string;
}

export function Popover({
  trigger,
  content,
  open: controlledOpen,
  onOpenChange,
  align = "left",
  placement = "auto",
  triggerTestId,
  contentTestId,
  className,
}: PopoverProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useControllableState(controlledOpen, false, onOpenChange);
  const [resolvedAlign, setResolvedAlign] = useState<"left" | "right" | "center">(align);
  const [openTop, setOpenTop] = useState(placement === "top");

  const close = useCallback(() => setOpen(false), [setOpen]);
  useOutsideClick([wrapRef], open, close);

  useEffect(() => {
    if (!open || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    if (placement === "top") {
      setOpenTop(true);
    } else if (placement === "bottom") {
      setOpenTop(false);
    } else {
      setOpenTop(rect.bottom + 260 > window.innerHeight - 16 && rect.top > 180);
    }

    if (align === "left" && rect.left + 260 > window.innerWidth - 12) {
      setResolvedAlign("right");
    } else {
      setResolvedAlign(align);
    }
  }, [open, align, placement]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        close();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, close]);

  return (
    <div ref={wrapRef} className={cx(styles.wrap, className)}>
      <div data-testid={triggerTestId} aria-expanded={open} onClick={() => setOpen(!open)}>
        {trigger}
      </div>
      {open ? (
        <div
          data-testid={contentTestId}
          className={cx(
            styles.panel,
            resolvedAlign === "right" && styles.alignRight,
            resolvedAlign === "center" && styles.alignCenter,
            openTop && styles.placeTop,
          )}
        >
          {content}
        </div>
      ) : null}
    </div>
  );
}
