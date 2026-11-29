"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

export type ConfirmationOptions = {
  eyebrow?: string;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "danger" | "accent";
};

export function useConfirmationDialog() {
  const [request, setRequest] = useState<ConfirmationOptions | null>(null);
  const resolver = useRef<((confirmed: boolean) => void) | null>(null);

  const confirm = useCallback((options: ConfirmationOptions) => {
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setRequest(options);
    });
  }, []);

  const resolve = useCallback((confirmed: boolean) => {
    const finish = resolver.current;
    resolver.current = null;
    setRequest(null);
    finish?.(confirmed);
  }, []);

  return {
    confirm,
    dialog: <ConfirmationDialog request={request} onResolve={resolve} />,
  };
}

function ConfirmationDialog({
  request,
  onResolve,
}: {
  request: ConfirmationOptions | null;
  onResolve: (confirmed: boolean) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const instanceId = useId();
  const descriptionId = `${instanceId}-description`;
  const titleId = `${instanceId}-title`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (request && !dialog.open) dialog.showModal();
    if (!request && dialog.open) dialog.close();
  }, [request]);

  const tone = request?.tone ?? "danger";

  return (
    <dialog
      aria-describedby={request ? descriptionId : undefined}
      aria-labelledby={request ? titleId : undefined}
      aria-modal="true"
      className={`confirmation-dialog confirmation-dialog-${tone}`}
      onCancel={(event) => {
        event.preventDefault();
        onResolve(false);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onResolve(false);
      }}
      ref={dialogRef}
    >
      {request ? (
        <div className="confirmation-dialog-content">
          <div className="confirmation-dialog-topline">
            <span className="confirmation-dialog-icon" aria-hidden="true">
              {tone === "danger" ? "!" : "✓"}
            </span>
            <button
              aria-label="Close dialog"
              className="confirmation-dialog-close"
              onClick={() => onResolve(false)}
              type="button"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          <p className="eyebrow confirmation-dialog-eyebrow">
            {request.eyebrow ?? "PLEASE CONFIRM"}
          </p>
          <h2 id={titleId}>{request.title}</h2>
          <p className="confirmation-dialog-description" id={descriptionId}>
            {request.description}
          </p>
          <div className="confirmation-dialog-actions">
            <button
              autoFocus
              className="button-secondary"
              onClick={() => onResolve(false)}
              type="button"
            >
              {request.cancelLabel ?? "Cancel"}
            </button>
            <button
              className={
                tone === "danger"
                  ? "confirmation-dialog-submit is-danger"
                  : "confirmation-dialog-submit"
              }
              onClick={() => onResolve(true)}
              type="button"
            >
              {request.confirmLabel}
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
