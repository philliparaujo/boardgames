import { ReactNode, useEffect, useRef } from "react";

// A modal dialog on the native <dialog> element, which handles focus and Escape.
export function Dialog({
  label,
  className = "",
  onClose,
  children,
}: {
  label: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open && el.showModal) el.showModal();
    // A long dialog should open at its heading, not scrolled to its first button.
    el?.querySelector<HTMLElement>("[data-focus-first]")?.focus();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`ui-dialog ${className}`}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // A click on the dialog itself (not its content) is a click on the backdrop.
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="ui-dialog-body">{children}</div>
    </dialog>
  );
}

// Asks before doing something that can't be undone.
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  busy,
  onConfirm,
  onClose,
}: {
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog label={title} className="ui-confirm" onClose={onClose}>
      <h2>{title}</h2>
      {children}
      <div className="ui-dialog-actions">
        <button type="button" className="btn" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="btn btn-danger-solid" onClick={onConfirm} disabled={busy}>
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
