import type { MouseEvent, ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { Spinner } from "./Spinner";
import { cx, onActivateKey } from "./utils/keyboard";
import styles from "./Button.module.css";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

export interface ButtonProps {
  children: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  trailingIcon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  className?: string | undefined;
  testId?: string;
  ariaLabel?: string;
  onClick?: (e: MouseEvent<HTMLDivElement>) => void;
}

export function Button({
  children,
  variant = "secondary",
  size = "md",
  icon,
  trailingIcon,
  loading = false,
  disabled = false,
  className,
  testId,
  ariaLabel,
  onClick,
}: ButtonProps) {
  const isDisabled = disabled || loading;

  const handleClick = (e: MouseEvent<HTMLDivElement>) => {
    if (isDisabled) return;
    onClick?.(e);
  };

  return (
    <div
      role="button"
      tabIndex={isDisabled ? -1 : 0}
      aria-disabled={isDisabled}
      aria-label={ariaLabel}
      data-testid={testId}
      className={cx(
        styles.btn,
        styles[variant],
        size === "sm" && styles.sm,
        isDisabled && styles.disabled,
        className,
      )}
      onClick={handleClick}
      onKeyDown={onActivateKey(() => {
        if (!isDisabled) {
          onClick?.({} as MouseEvent<HTMLDivElement>);
        }
      }, isDisabled)}
    >
      {loading ? <Spinner size={15} /> : icon ? <Icon name={icon} /> : null}
      <span>{children}</span>
      {trailingIcon ? <Icon name={trailingIcon} /> : null}
    </div>
  );
}

export interface IconButtonProps {
  icon: IconName;
  ariaLabel: string;
  active?: boolean;
  size?: ButtonSize;
  disabled?: boolean;
  className?: string | undefined;
  testId?: string;
  onClick?: () => void;
}

export function IconButton({
  icon,
  ariaLabel,
  active = false,
  size = "md",
  disabled = false,
  className,
  testId,
  onClick,
}: IconButtonProps) {
  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label={ariaLabel}
      aria-disabled={disabled}
      data-testid={testId}
      className={cx(
        styles.iconBtn,
        size === "sm" && styles.iconBtnSm,
        active && styles.active,
        disabled && styles.disabled,
        className,
      )}
      onClick={() => {
        if (!disabled) onClick?.();
      }}
      onKeyDown={onActivateKey(() => onClick?.(), disabled)}
    >
      <Icon name={icon} size={size === "sm" ? 15 : 18} />
    </div>
  );
}

export interface ToggleButtonProps {
  children?: ReactNode;
  icon?: IconName;
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
  ariaLabel?: string;
  size?: ButtonSize;
  disabled?: boolean;
  className?: string | undefined;
  testId?: string;
}

export function ToggleButton({
  children,
  icon,
  pressed,
  onPressedChange,
  ariaLabel,
  size = "md",
  disabled = false,
  className,
  testId,
}: ToggleButtonProps) {
  const toggle = () => {
    if (!disabled) onPressedChange(!pressed);
  };

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-pressed={pressed}
      aria-label={ariaLabel}
      aria-disabled={disabled}
      data-testid={testId}
      className={cx(
        children ? styles.btn : styles.iconBtn,
        children ? styles.secondary : undefined,
        size === "sm" && (children ? styles.sm : styles.iconBtnSm),
        pressed && styles.active,
        disabled && styles.disabled,
        className,
      )}
      onClick={toggle}
      onKeyDown={onActivateKey(toggle, disabled)}
    >
      {icon ? <Icon name={icon} size={size === "sm" ? 15 : 18} /> : null}
      {children ? <span>{children}</span> : null}
    </div>
  );
}
