import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { Icon, type IconName } from "./Icon";
import { clamp, cx, isActivateKey, useOutsideClick } from "./utils/keyboard";
import styles from "./Menu.module.css";

export interface MenuItemDef {
  readonly id: string;
  readonly label?: string;
  readonly icon?: IconName;
  readonly shortcut?: string;
  readonly danger?: boolean;
  readonly disabled?: boolean;
  readonly separator?: boolean;
  readonly testId?: string;
  readonly onSelect?: () => void;
}

interface MenuListProps {
  items: ReadonlyArray<MenuItemDef>;
  onClose: () => void;
  className?: string | undefined;
  style?: React.CSSProperties;
  testId?: string | undefined;
}

function MenuList({ items, onClose, className, style, testId }: MenuListProps) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const actionItems = items.filter((i) => !i.separator);
  const [focusIdx, setFocusIdx] = useState(0);

  useEffect(() => {
    listRef.current?.focus();
  }, []);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (actionItems.length === 0) return;

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const delta = e.key === "ArrowDown" ? 1 : -1;
      setFocusIdx((prev) => (prev + delta + actionItems.length) % actionItems.length);
      return;
    }

    if (isActivateKey(e.key)) {
      e.preventDefault();
      const target = actionItems[focusIdx];
      if (target && !target.disabled) {
        target.onSelect?.();
        onClose();
      }
    }
  };

  let actionCounter = -1;
  return (
    <div
      ref={listRef}
      role="menu"
      tabIndex={-1}
      data-testid={testId}
      style={style}
      className={cx(styles.menuSurface, className)}
      onKeyDown={handleKeyDown}
    >
      {items.map((item) => {
        if (item.separator) {
          return <div key={item.id} role="separator" className={styles.sep} />;
        }
        actionCounter += 1;
        const myActionIdx = actionCounter;
        return (
          <div
            key={item.id}
            role="menuitem"
            aria-disabled={item.disabled}
            data-testid={item.testId}
            className={cx(
              styles.item,
              myActionIdx === focusIdx && styles.itemFocused,
              item.danger && styles.danger,
              item.disabled && styles.disabled,
            )}
            onMouseEnter={() => setFocusIdx(myActionIdx)}
            onClick={() => {
              if (item.disabled) return;
              item.onSelect?.();
              onClose();
            }}
          >
            {item.icon ? <Icon name={item.icon} size={16} /> : null}
            <span className={styles.label}>{item.label}</span>
            {item.shortcut ? <span className={styles.shortcut}>{item.shortcut}</span> : null}
          </div>
        );
      })}
    </div>
  );
}

export interface MenuProps {
  trigger: ReactNode;
  items: ReadonlyArray<MenuItemDef>;
  align?: "left" | "right" | "auto";
  triggerTestId?: string;
  menuTestId?: string;
  className?: string;
}

export function Menu({
  trigger,
  items,
  align = "auto",
  triggerTestId,
  menuTestId,
  className,
}: MenuProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [openRight, setOpenRight] = useState(align === "right");
  const [openUp, setOpenUp] = useState(false);

  const close = useCallback(() => setOpen(false), []);
  useOutsideClick([wrapRef], open, close);

  useEffect(() => {
    if (!open) return;
    const onEscape = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        close();
      }
    };
    window.addEventListener("keydown", onEscape, true);
    return () => window.removeEventListener("keydown", onEscape, true);
  }, [open, close]);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && wrapRef.current) {
        const rect = wrapRef.current.getBoundingClientRect();
        const estimatedWidth = 235;
        const estimatedHeight = Math.min(380, items.length * 36 + 16);
        setOpenRight(
          align === "right" ||
            (align === "auto" && rect.left + estimatedWidth > window.innerWidth - 12),
        );
        setOpenUp(rect.bottom + estimatedHeight > window.innerHeight - 12 && rect.top > 140);
      }
      return next;
    });
  };

  return (
    <div ref={wrapRef} className={cx(styles.menuWrap, className)}>
      <div
        data-testid={triggerTestId}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={handleToggle}
      >
        {trigger}
      </div>
      {open ? (
        <MenuList
          items={items}
          onClose={close}
          className={cx(
            styles.menuPopup,
            openRight && styles.menuPopupRight,
            openUp && styles.menuPopupTop,
          )}
          testId={menuTestId}
        />
      ) : null}
    </div>
  );
}

export interface ContextMenuProps {
  children: ReactNode;
  items: ReadonlyArray<MenuItemDef>;
  areaTestId?: string;
  menuTestId?: string;
  className?: string | undefined;
}

export function ContextMenu({
  children,
  items,
  areaTestId,
  menuTestId,
  className,
}: ContextMenuProps) {
  const menuWrapRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  const close = useCallback(() => setPos(null), []);
  useOutsideClick([menuWrapRef], pos !== null, close);

  const handleContextMenu = (e: MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const x = clamp(e.clientX, 8, Math.max(8, window.innerWidth - 220));
    const y = clamp(e.clientY, 8, Math.max(8, window.innerHeight - items.length * 36 - 16));
    setPos({ x, y });
  };

  return (
    <div data-testid={areaTestId} className={className} onContextMenu={handleContextMenu}>
      {children}
      {pos ? (
        <div ref={menuWrapRef}>
          <MenuList
            items={items}
            onClose={close}
            className={styles.contextPopup}
            style={{ left: pos.x, top: pos.y }}
            testId={menuTestId}
          />
        </div>
      ) : null}
    </div>
  );
}
