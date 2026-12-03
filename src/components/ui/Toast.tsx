import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useToastStore, type ToastItem, type ToastTone } from "../../stores/toastStore";
import { IconButton } from "./Button";
import { Icon, type IconName } from "./Icon";
import styles from "./Toast.module.css";

const TONE_ICON: Record<ToastTone, IconName> = {
  info: "info",
  success: "check-circle",
  warning: "alert-circle",
  danger: "alert-circle",
};

const TONE_CLASS: Record<ToastTone, string> = {
  info: styles.iconInfo ?? "",
  success: styles.iconSuccess ?? "",
  warning: styles.iconWarning ?? "",
  danger: styles.iconDanger ?? "",
};

function ToastCard({ item }: { item: ToastItem }) {
  const dismiss = useToastStore((s) => s.dismiss);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || item.durationMs <= 0) return;
    const timer = window.setTimeout(() => dismiss(item.id), item.durationMs);
    return () => window.clearTimeout(timer);
  }, [dismiss, item.durationMs, item.id, paused]);

  return (
    <div
      role="status"
      data-testid="toast-item"
      className={styles.toast}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <Icon name={TONE_ICON[item.tone]} className={TONE_CLASS[item.tone]} />
      <div className={styles.content}>
        <div className={styles.title}>{item.title}</div>
        {item.message ? <div className={styles.message}>{item.message}</div> : null}
      </div>
      <IconButton
        icon="close"
        size="sm"
        ariaLabel="Tutup notifikasi"
        onClick={() => dismiss(item.id)}
      />
    </div>
  );
}

export function ToastViewport() {
  const toasts = useToastStore((s) => s.toasts);
  if (toasts.length === 0) return null;

  return createPortal(
    <div className={styles.viewport} aria-live="polite" data-testid="toast-viewport">
      {toasts.map((t) => (
        <ToastCard key={t.id} item={t} />
      ))}
    </div>,
    document.body,
  );
}
