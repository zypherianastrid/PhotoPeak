import { useState, type KeyboardEvent, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { cx, isActivateKey } from "./utils/keyboard";
import styles from "./TreeItem.module.css";

export interface TreeItemProps {
  label: string;
  icon?: IconName;
  meta?: string;
  depth?: number;
  selected?: boolean;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  onSelect?: () => void;
  children?: ReactNode;
  testId?: string;
}

export function TreeItem({
  label,
  icon = "folder",
  meta,
  depth = 0,
  selected = false,
  defaultExpanded = false,
  expanded: controlledExpanded,
  onExpandedChange,
  onSelect,
  children,
  testId,
}: TreeItemProps) {
  const [uncontrolledExpanded, setUncontrolledExpanded] = useState(defaultExpanded);
  const isControlled = controlledExpanded !== undefined;
  const expanded = isControlled ? controlledExpanded : uncontrolledExpanded;
  const hasChildren = Boolean(children);

  const toggleExpand = () => {
    if (!hasChildren) return;
    const next = !expanded;
    if (!isControlled) setUncontrolledExpanded(next);
    onExpandedChange?.(next);
  };

  const handleClick = () => {
    onSelect?.();
    if (hasChildren) toggleExpand();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (isActivateKey(e.key)) {
      e.preventDefault();
      handleClick();
    } else if (e.key === "ArrowRight" && hasChildren && !expanded) {
      e.preventDefault();
      toggleExpand();
    } else if (e.key === "ArrowLeft" && hasChildren && expanded) {
      e.preventDefault();
      toggleExpand();
    }
  };

  return (
    <div>
      <div
        role="treeitem"
        tabIndex={0}
        aria-selected={selected}
        aria-expanded={hasChildren ? expanded : undefined}
        data-testid={testId}
        className={cx(styles.row, selected && styles.selected)}
        style={{ paddingLeft: `${hasChildren ? 10 + depth * 16 : 12 + depth * 16}px` }}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
      >
        {hasChildren ? (
          <div className={cx(styles.chevron, expanded && styles.chevronOpen)}>
            <Icon name="chevron-right" size={14} />
          </div>
        ) : null}
        <Icon name={icon} size={16} />
        <span className={styles.label}>{label}</span>
        {meta ? <span className={styles.meta}>{meta}</span> : null}
      </div>
      {hasChildren && expanded ? (
        <div role="group" className={styles.children}>
          {children}
        </div>
      ) : null}
    </div>
  );
}

export interface ListItemProps {
  label: string;
  icon?: IconName;
  meta?: string;
  selected?: boolean;
  onSelect?: () => void;
  testId?: string;
}

export function ListItem({ label, icon, meta, selected = false, onSelect, testId }: ListItemProps) {
  return (
    <div
      role="listitem"
      tabIndex={0}
      aria-selected={selected}
      data-testid={testId}
      className={cx(styles.row, selected && styles.selected)}
      style={{ paddingLeft: "12px" }}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (isActivateKey(e.key)) {
          e.preventDefault();
          onSelect?.();
        }
      }}
    >
      {icon ? <Icon name={icon} size={16} /> : null}
      <span className={styles.label}>{label}</span>
      {meta ? <span className={styles.meta}>{meta}</span> : null}
    </div>
  );
}
