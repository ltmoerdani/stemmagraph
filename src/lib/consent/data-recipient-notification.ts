/**
 * Pure module for phase II data recipient notification (STG v127-ii).
 * Source: VISION-stemmagraph gap 3 (full consent flow) and research note
 * notes/289 (ICO backup beyond use, Recital 27 deceased, GDPR
 * Art. 44.7.a notification content, Art. 44.7.b disproportionate effort
 * exemption). This module purely decides whether a data holder must
 * notify data recipients, is exempt, or is deferred. No external imports
 * other than the staleness constant from backup-policy.
 */

import { BACKUP_STALENESS_THRESHOLD_DAYS } from './backup-policy';

/** Data recipient notification assessment input. Timestamps are ISO 8601. */
export interface DataRecipientNotificationInput {
  /** Number of affected data recipients. */
  recipientCount: number;
  /** Timestamp of the last backup, optional. Absent means there is no basis for a staleness assessment. */
  lastBackupAt?: string;
  /** true when the data subject is deceased (Recital 27). */
  deceasedFlag: boolean;
  /** Assessment point in time, so the function stays deterministic. */
  nowIso: string;
}

/** Assessment result for a single point in time. */
export interface Verdict {
  /** notify: must notify; exempt: exempted; defer: deferred. */
  decision: 'notify' | 'exempt' | 'defer';
  /** Short reason, always present, referring to the governing rule. */
  reason: string;
}

const MS_PER_DAY = 86_400_000;

/**
 * True when the last backup is stale relative to nowIso.
 * The day threshold is imported from backup-policy so there is no duplicate
 * constant. A corrupt timestamp is not treated as stale here because
 * staleness cannot be proven, unlike the backup module which picks the
 * conservative side for restore safety.
 */
function isBackupStaleForNotification(lastBackupAt: string, nowIso: string): boolean {
  const lastMs = Date.parse(lastBackupAt);
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(lastMs) || Number.isNaN(nowMs)) {
    return false;
  }
  const ageDays = Math.floor((nowMs - lastMs) / MS_PER_DAY);
  return ageDays >= BACKUP_STALENESS_THRESHOLD_DAYS;
}

/**
 * True when the recipient count reaches the disproportionate effort threshold.
 * The threshold is 100 recipients (Art. 44.7.b): exactly 100 already meets
 * the threshold, below it notification is still considered feasible.
 */
function reachesEffortThreshold(recipientCount: number): boolean {
  return recipientCount >= 100;
}

/**
 * Compute the data recipient notification decision. Priority order:
 * (a) deceased exempt per Recital 27, (b) effort threshold exempt per
 * Art. 44.7.b, (c) stale backup deferred, (d) the rest notify per
 * Art. 44.7.a. Pure function: the same input yields the same verdict.
 */
export function evaluateRecipientNotification(input: DataRecipientNotificationInput): Verdict {
  if (input.deceasedFlag) {
    return {
      decision: 'exempt',
      reason: 'Recital 27 GDPR: personal data of a deceased person is not subject to GDPR, the data recipient notification obligation lapses',
    };
  }
  if (reachesEffortThreshold(input.recipientCount)) {
    return {
      decision: 'exempt',
      reason: 'Art. 44.7.b GDPR: notification would require disproportionate effort because the recipient count reaches the 100-recipient threshold',
    };
  }
  if (input.lastBackupAt !== undefined && isBackupStaleForNotification(input.lastBackupAt, input.nowIso)) {
    return {
      decision: 'defer',
      reason: 'Backup stale beyond the BACKUP_STALENESS_THRESHOLD_DAYS threshold, notification deferred until the backup is reviewed',
    };
  }
  return {
    decision: 'notify',
    reason: 'Art. 44.7.a GDPR: notification must state what data was given, the purpose of giving it, the data source, and the data subject rights',
  };
}
