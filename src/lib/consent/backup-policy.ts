/**
 * Pure module for backup staleness policy phase I (STG v127-i).
 * Backups produced by merge/purge may be kept for as long as needed as long as
 * they are stored outside the production system (ICO, backup beyond use; research in
 * notes/289, referencing Recital 27 and Art. 44 GDPR). This module only
 * evaluates purely: how stale a backup is, whether it is still
 * within the retention limit, and how far it is from the merge point.
 * No external imports, consistent with the other consent modules.
 */

/**
 * Age limit at which a backup is considered stale, in days.
 * References the ICO backup beyond use research note in notes/289: a backup
 * older than 30 days must be considered stale and not fit to restore
 * into the production system without a re-review.
 */
export const BACKUP_STALENESS_THRESHOLD_DAYS = 30;

/**
 * Upper limit of backup retention, in days. Once past this age the backup
 * must be deleted from the archive location, not merely flagged as stale.
 * The value is 3x the staleness threshold as a review window.
 */
export const BACKUP_RETENTION_CAP_DAYS = 90;

/** Backup policy evaluation input. All timestamps are in ISO 8601 format. */
export interface BackupPolicyInput {
  /** Timestamp of the last backup. */
  lastBackupAt: string;
  /** Timestamp of the merge point bounding the data version, optional. */
  mergePointAt?: string;
}

/** Backup policy verdict for a single time point. */
export interface BackupPolicyVerdict {
  /** true when the backup age reaches or exceeds the staleness threshold. */
  isStale: boolean;
  /** Backup age in whole days (rounded down). */
  ageDays: number;
  /** true when the backup age is still within the retention limit. */
  withinRetention: boolean;
  /** Whole days since the merge point, or null when there is no merge point. */
  deltaSinceMergePointDays: number | null;
}

const MS_PER_DAY = 86_400_000;

/**
 * Compute the backup age in whole days relative to nowIso.
 * A broken timestamp input is not thrown as an error; the age
 * is returned as Infinity so the evaluator behaves conservatively
 * (a backup without a clear time is treated as stale).
 */
export function backupStalenessDays(lastBackupAt: string, nowIso: string): number {
  const lastMs = Date.parse(lastBackupAt);
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(lastMs) || Number.isNaN(nowMs)) {
    return Number.POSITIVE_INFINITY;
  }
  return Math.floor((nowMs - lastMs) / MS_PER_DAY);
}

/**
 * Raw age value in milliseconds, or Infinity when parsing fails.
 * Boolean computations use the raw value so the exact 30-day boundary
 * is not shifted by rounding.
 */
function rawAgeMs(timestamp: string, nowIso: string): number {
  const tsMs = Date.parse(timestamp);
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(tsMs) || Number.isNaN(nowMs)) {
    return Number.POSITIVE_INFINITY;
  }
  return nowMs - tsMs;
}

/**
 * A backup is considered stale when its age reaches or exceeds 30 days
 * (the threshold itself, not only above it). Broken timestamps are also treated as stale.
 */
export function isBackupStale(lastBackupAt: string, nowIso: string): boolean {
  const ageMs = rawAgeMs(lastBackupAt, nowIso);
  if (!Number.isFinite(ageMs)) {
    return true;
  }
  return ageMs >= BACKUP_STALENESS_THRESHOLD_DAYS * MS_PER_DAY;
}

/**
 * Evaluate one backup policy at the time point nowIso. Pure function:
 * the result depends only on the inputs, with no IO and no system clock.
 * A merge point that is missing or broken yields null in the
 * delta, not an exception, so phase II callers can use the result
 * as-is.
 */
export function evaluateBackupPolicy(
  input: BackupPolicyInput,
  nowIso: string,
): BackupPolicyVerdict {
  const ageMs = rawAgeMs(input.lastBackupAt, nowIso);
  const finiteAge = Number.isFinite(ageMs);
  const isStale = !finiteAge || ageMs >= BACKUP_STALENESS_THRESHOLD_DAYS * MS_PER_DAY;
  const withinRetention = finiteAge && ageMs <= BACKUP_RETENTION_CAP_DAYS * MS_PER_DAY;

  let deltaSinceMergePointDays: number | null = null;
  if (typeof input.mergePointAt === 'string' && input.mergePointAt.length > 0) {
    const mergeMs = Date.parse(input.mergePointAt);
    const nowMs = Date.parse(nowIso);
    if (!Number.isNaN(mergeMs) && !Number.isNaN(nowMs)) {
      deltaSinceMergePointDays = Math.floor((nowMs - mergeMs) / MS_PER_DAY);
    }
  }

  return {
    isStale,
    ageDays: finiteAge ? Math.floor(ageMs / MS_PER_DAY) : Number.POSITIVE_INFINITY,
    withinRetention,
    deltaSinceMergePointDays,
  };
}
