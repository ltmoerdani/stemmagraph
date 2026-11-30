/**
 * SQLite backup runner: copy the live database into a timestamped file in
 * the backup folder, then apply retention (delete the oldest files beyond
 * `keep`). Errors are caught and logged, never thrown, so a backup failure
 * never takes down the server process.
 */
import { mkdirSync, readdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { backupFileNameFor, planRetention } from "./backupPlanner";

export interface RunBackupResult {
  ok: boolean;
  path?: string;
  error?: string;
  pruned?: string[];
}

/**
 * Single source of truth for backup folder configuration. Used by the
 * runner and the backup listing route so the two can never disagree on
 * the folder.
 */
export function resolveBackupDir(): string {
  return process.env.BACKUP_DIR ?? "data/backups";
}

/** Delete retention files one by one; individual failures are only logged. */
function pruneFiles(toDelete: string[], backupDir: string): string[] {
  const pruned: string[] = [];
  for (const name of toDelete) {
    try {
      unlinkSync(path.join(backupDir, name));
      pruned.push(name);
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      console.error(`[backup] retention failed to delete ${name}: ${error}`);
    }
  }
  return pruned;
}

export async function runBackup(opts?: {
  dbPath?: string;
  backupDir?: string;
  keep?: number;
}): Promise<RunBackupResult> {
  try {
    const rawDb = opts?.dbPath ?? process.env.DATABASE_URL ?? "";
    const dbPath = rawDb.startsWith("file:") ? rawDb.slice("file:".length) : rawDb;
    if (!dbPath) {
      const error = "DATABASE_URL is not available";
      console.error(`[backup] ${error}`);
      return { ok: false, error };
    }
    const backupDir = opts?.backupDir ?? resolveBackupDir();
    mkdirSync(backupDir, { recursive: true });
    const destPath = path.join(backupDir, backupFileNameFor(new Date()));
    const db = new Database(dbPath);
    try {
      await db.backup(destPath);
    } finally {
      db.close();
    }
    const keep = opts?.keep ?? Number(process.env.BACKUP_KEEP ?? "14");
    const keepSafe = Number.isFinite(keep) && keep >= 0 ? keep : 14;
    const all = readdirSync(backupDir).filter((f) => f.endsWith(".db"));
    const toDelete = planRetention(all, keepSafe);
    const pruned = pruneFiles(toDelete, backupDir);
    return { ok: true, path: destPath, pruned };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error(`[backup] failed: ${error}`);
    return { ok: false, error };
  }
}
