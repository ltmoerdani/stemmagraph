import React from 'react';
import { useTranslation } from 'react-i18next';
import { useFamilyStore } from '../../store/familyStore';

/**
 * Offline status banner (GOAL v109 slice 2): renders only while the store
 * flags offlineLoaded, meaning members were loaded from the on-device
 * snapshot because the adapter fetch failed (connection lost).
 * GOAL v111 slice 2b: the reconnect status line renders only for status
 * 'refreshed' (server data reloaded) or 'kept' (local data preserved);
 * 'idle' and 'offline_still' add no extra line. Still a single role=status
 * container so the v109 test keeps passing.
 * GOAL v112 slice 3: outbox badge line while local changes wait to be sent,
 * a button that opens the confirmation dialog, and the flush result line.
 * Pure UI: no props, no side effects.
 */
export const OfflineBanner: React.FC = () => {
  const { t } = useTranslation('common');
  const offlineLoaded = useFamilyStore((s) => s.offlineLoaded);
  const reconnectStatus = useFamilyStore((s) => s.reconnectStatus);
  const outboxPendingCount = useFamilyStore((s) => s.outboxPendingCount);
  const outboxStatus = useFamilyStore((s) => s.outboxStatus);
  const setOutboxConfirmOpen = useFamilyStore((s) => s.setOutboxConfirmOpen);

  if (!offlineLoaded) {
    return null;
  }

  return (
    <div role="status" aria-live="polite" data-testid="offline-banner">
      {t('offline.banner')}
      {reconnectStatus === 'refreshed' && (
        <div data-testid="offline-reconnect-status">{t('offline.reconnect.refreshed')}</div>
      )}
      {reconnectStatus === 'kept' && (
        <div data-testid="offline-reconnect-status">{t('offline.reconnect.kept')}</div>
      )}
      {outboxPendingCount > 0 && (
        <div data-testid="offline-outbox-badge">
          {t('offline.outbox.pending', { count: outboxPendingCount })}
          <button
            type="button"
            data-testid="offline-outbox-flush"
            onClick={() => setOutboxConfirmOpen(true)}
          >
            {t('offline.outbox.send')}
          </button>
        </div>
      )}
      {outboxStatus === 'flushed' && (
        <div data-testid="offline-outbox-status">{t('offline.outbox.flushed')}</div>
      )}
      {outboxStatus === 'failed' && (
        <div data-testid="offline-outbox-status">{t('offline.outbox.failed')}</div>
      )}
    </div>
  );
};
