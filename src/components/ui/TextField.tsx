import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";
import { Icon, type IconName } from "./Icon";
import { cx, onActivateKey } from "./utils/keyboard";
import styles from "./TextField.module.css";

export interface TextFieldProps {
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  leadingIcon?: IconName;
  clearable?: boolean;
  disabled?: boolean;
  error?: string;
  ariaLabel?: string;
  onSubmit?: (value: string) => void;
  className?: string;
  testId?: string;
  inputTestId?: string;
  clearTestId?: string;
}

/**
 * Custom text input built over an abstracted contentEditable surface
 * (no native <input> or <textarea>) with plain-text paste, IME support, and undo/redo history.
 */
export function TextField({
  value,
  onValueChange,
  placeholder = "",
  leadingIcon,
  clearable = true,
  disabled = false,
  error,
  ariaLabel = "Input teks",
  onSubmit,
  className,
  testId,
  inputTestId,
  clearTestId,
}: TextFieldProps) {
  const editRef = useRef<HTMLDivElement | null>(null);
  const composingRef = useRef(false);
  const [history, setHistory] = useState<string[]>([value]);
  const [historyIdx, setHistoryIdx] = useState(0);

  // Sync external value changes into the contentEditable DOM node cleanly
  useEffect(() => {
    const el = editRef.current;
    if (!el || composingRef.current) return;
    if (el.textContent !== value) {
      el.textContent = value;
    }
  }, [value]);

  const pushHistory = useCallback(
    (next: string) => {
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdx + 1);
        if (sliced[sliced.length - 1] === next) return prev;
        const updated = [...sliced, next];
        setHistoryIdx(updated.length - 1);
        return updated;
      });
    },
    [historyIdx],
  );

  const emitChange = useCallback(
    (next: string, recordHistory = true) => {
      const sanitized = next.replace(/[\r\n]+/g, "");
      if (recordHistory) pushHistory(sanitized);
      onValueChange(sanitized);
    },
    [onValueChange, pushHistory],
  );

  const handleInput = () => {
    if (composingRef.current || disabled) return;
    const raw = editRef.current?.textContent ?? "";
    emitChange(raw, true);
  };

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    const pasted = e.clipboardData.getData("text/plain").replace(/[\r\n]+/g, " ");
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    range.deleteContents();
    const textNode = document.createTextNode(pasted);
    range.insertNode(textNode);
    range.setStartAfter(textNode);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
    emitChange(editRef.current?.textContent ?? "", true);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === "Enter") {
      e.preventDefault();
      onSubmit?.(value);
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
      e.preventDefault();
      if (historyIdx > 0) {
        const nextIdx = historyIdx - 1;
        const restored = history[nextIdx] ?? "";
        setHistoryIdx(nextIdx);
        onValueChange(restored);
      }
      return;
    }

    if (
      (e.ctrlKey || e.metaKey) &&
      (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))
    ) {
      e.preventDefault();
      if (historyIdx < history.length - 1) {
        const nextIdx = historyIdx + 1;
        const restored = history[nextIdx] ?? "";
        setHistoryIdx(nextIdx);
        onValueChange(restored);
      }
    }
  };

  const handleClear = () => {
    if (disabled) return;
    if (editRef.current) {
      editRef.current.textContent = "";
      editRef.current.focus();
    }
    emitChange("", true);
  };

  return (
    <div className={cx(styles.root, className)} data-testid={testId}>
      <div
        className={cx(
          styles.field,
          error ? styles.errorField : undefined,
          disabled && styles.disabled,
        )}
        onClick={() => {
          if (!disabled) editRef.current?.focus();
        }}
      >
        {leadingIcon ? <Icon name={leadingIcon} className={styles.icon} /> : null}
        <div className={styles.inputWrap}>
          {value.length === 0 && placeholder ? (
            <span className={styles.placeholder}>{placeholder}</span>
          ) : null}
          <div
            ref={editRef}
            role="textbox"
            aria-label={ariaLabel}
            aria-disabled={disabled}
            aria-invalid={Boolean(error)}
            data-testid={inputTestId}
            contentEditable={!disabled}
            suppressContentEditableWarning
            spellCheck={false}
            tabIndex={disabled ? -1 : 0}
            className={styles.editable}
            onInput={handleInput}
            onPaste={handlePaste}
            onKeyDown={handleKeyDown}
            onCompositionStart={() => {
              composingRef.current = true;
            }}
            onCompositionEnd={() => {
              composingRef.current = false;
              emitChange(editRef.current?.textContent ?? "", true);
            }}
          />
        </div>
        {clearable && value.length > 0 && !disabled ? (
          <div
            role="button"
            tabIndex={0}
            aria-label="Hapus teks"
            data-testid={clearTestId}
            className={styles.clearBtn}
            onClick={(e) => {
              e.stopPropagation();
              handleClear();
            }}
            onKeyDown={onActivateKey(handleClear)}
          >
            <Icon name="close" size={14} />
          </div>
        ) : null}
      </div>
      {error ? <span className={styles.errorText}>{error}</span> : null}
    </div>
  );
}
