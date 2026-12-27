import { t } from "../utils/format";
import {
  cloneElement,
  useEffect,
  useId,
  useRef,
  type ReactElement,
  type ReactNode,
  type ComponentProps,
} from "react";
import { createPortal } from "react-dom";
import { X, Gift } from "lucide-react";
import { useLayer } from "../utils/layers";
export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & {
  variant?: "primary" | "secondary" | "outline";
}) {
  return <button className={`button-${variant} ${className}`} {...props} />;
}
/** One message under the control it belongs to; focus moves there on submit. */
export function FieldError({ id, children }: { id?: string; children?: string }) {
  return children ? <p className="field-error" id={id} role="alert">{children}</p> : null;
}
export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactElement<{ id?: string; "aria-invalid"?: boolean; "aria-describedby"?: string }>;
}) {
  const id = useId();
  return (
    <div className={`field ${error ? "has-error" : ""}`}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {cloneElement(children, error
        ? { id, "aria-invalid": true, "aria-describedby": `${id}-error` }
        : { id })}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty-card">
      <Gift size={28} />
      {children}
    </div>
  );
}
export function Sheet({
  title,
  busy = false,
  onClose,
  children,
}: {
  title: string;
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null),
    titleId = useId();
  const isTop = useLayer(() => { if (!busy) onClose(); });
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null,
      overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current
      ?.querySelector<HTMLElement>("input,select,textarea,button")
      ?.focus();
    return () => {
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        // A nested sheet (photo crop, a question) owns Escape while it is open.
        if (!isTop()) return;
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [busy, onClose]);
  return (
    <div
      className="overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Tab") {
          const nodes = ref.current?.querySelectorAll<HTMLElement>(
            "button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]",
          );
          if (!nodes?.length) return;
          const first = nodes[0],
            last = nodes[nodes.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }}
    >
      <section
        className="sheet"
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="sheet-grab" />
        <div className="sheet-heading">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className="sheet-close"
            aria-label={t("Close","Закрыть")}
            disabled={busy}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

export interface ConfirmRequest {
  title: string;
  text: string;
  confirmLabel: string;
  danger?: boolean;
}
/** A question above any other sheet. Replaces the browser's own confirm(). */
export function ConfirmSheet({ title, text, confirmLabel, danger, onAnswer }: ConfirmRequest & {
  onAnswer: (yes: boolean) => void;
}) {
  return createPortal(
    <div className="question-layer">
      <Sheet title={title} onClose={() => onAnswer(false)}>
        <p className="question-text">{text}</p>
        <div className="question-actions">
          <Button type="button" className={danger ? "button-danger-solid" : ""} onClick={() => onAnswer(true)}>
            {confirmLabel}
          </Button>
          <Button type="button" variant="secondary" onClick={() => onAnswer(false)}>
            {t("Cancel", "Отмена")}
          </Button>
        </div>
      </Sheet>
    </div>,
    document.body,
  );
}
