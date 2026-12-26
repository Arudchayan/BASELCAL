import { useRef, type ReactNode } from 'react';
import { useFocusTrap } from './useFocusTrap';

export type ConfirmRequest = {
  title: string;
  message: string;
  preview?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  variant: 'confirm' | 'alert';
  onConfirm: () => void;
};

/**
 * Minimal confirm/alert dialog reusing the ShareModal chrome
 * (modal-backdrop + glass-panel share-card) with focus trap + Escape.
 */
export function ConfirmDialog({ request, onClose }: { request: ConfirmRequest; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  // Cancel is the first control when replacing a plan; alerts have only OK.
  useFocusTrap(dialogRef, { onEscape: onClose, initialFocusRef: cancelRef });
  const confirm = () => {
    request.onConfirm();
    onClose();
  };
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
        className="glass-panel share-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <h2 id="confirm-dialog-title" style={{ margin: 0, fontSize: 18 }}>
            {request.title}
          </h2>
        </div>
        <p id="confirm-dialog-message" className="micro" style={{ margin: 0, whiteSpace: 'pre-line' }}>
          {request.message}
        </p>
        {request.preview}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
          {request.variant === 'confirm' && (
            <button ref={cancelRef} type="button" className="btn btn--ghost" onClick={onClose}>
              {request.cancelLabel ?? 'Cancel'}
            </button>
          )}
          <button type="button" className="btn btn--primary" onClick={confirm}>
            {request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
