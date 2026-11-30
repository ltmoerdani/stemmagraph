import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Outbox send confirmation dialog (GOAL v112 slice 3, part F).
 * WAI-ARIA APG alertdialog pattern: role alertdialog, aria-modal, title and
 * description referenced via aria-labelledby and aria-describedby. Initial focus
 * on the Cancel button, Escape cancels, clicking the overlay cancels,
 * focus is returned to the calling element when the dialog closes (with a guard
 * that the element still exists in the document).
 */
interface OutboxConfirmDialogProps {
  open: boolean;
  count: number;
  onCancel: () => void;
  onConfirm: () => void;
}

export const OutboxConfirmDialog: React.FC<OutboxConfirmDialogProps> = ({
  open,
  count,
  onCancel,
  onConfirm,
}) => {
  const { t } = useTranslation('common');
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      // Store the calling element before focus moves into the dialog.
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      cancelRef.current?.focus();
      return;
    }
    // Close: return focus to the caller when it still exists in the document.
    const opener = openerRef.current;
    if (opener && document.contains(opener)) {
      opener.focus();
    }
    openerRef.current = null;
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) {
    return null;
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onMouseDown={(event) => {
        // Interaction outside the dialog box counts as cancel.
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="outbox-confirm-title"
        aria-describedby="outbox-confirm-desc"
        style={{ background: '#fff', padding: '1.5rem', borderRadius: 8, maxWidth: 420 }}
      >
        <h2 id="outbox-confirm-title">{t('offline.outbox.confirm', { count })}</h2>
        <p id="outbox-confirm-desc">{t('offline.outbox.confirm_desc')}</p>
        <button type="button" data-testid="outbox-cancel" ref={cancelRef} onClick={onCancel}>
          {t('offline.outbox.cancel')}
        </button>
        <button type="button" data-testid="outbox-confirm" onClick={onConfirm}>
          {t('offline.outbox.confirm_action')}
        </button>
      </div>
    </div>
  );
};
