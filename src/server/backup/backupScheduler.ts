/**
 * Automatic backup scheduler v406+v407. Interval from the
 * BACKUP_INTERVAL_HOURS env var, default 24 hours. Startup does not back up
 * unless BACKUP_ON_BOOT=true (phase 2 option; the default false preserves
 * the v406 behavior: the first pass waits one full interval).
 */
import { runBackup } from './backupRunner';

const HOUR_MS = 60 * 60 * 1000;

export function startBackupScheduler(): NodeJS.Timeout {
  const hours = Number(process.env.BACKUP_INTERVAL_HOURS ?? '24');
  const intervalMs = (Number.isFinite(hours) && hours > 0 ? hours : 24) * HOUR_MS;
  if (process.env.BACKUP_ON_BOOT === 'true') {
    void runBackup().catch((e) => {
      console.error('[backup] boot pass failed:', (e as Error).message);
    });
  }
  const timer = setInterval(() => {
    void runBackup().catch((e) => {
      console.error('[backup] scheduled pass failed:', (e as Error).message);
    });
  }, intervalMs);
  timer.unref();
  const bootNote = process.env.BACKUP_ON_BOOT === 'true' ? ', boot pass active' : '';
  console.log(`[backup] automatic backup scheduler running (every ${Number.isFinite(hours) && hours > 0 ? hours : 24}h${bootNote})`);
  return timer;
}
