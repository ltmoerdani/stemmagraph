// Pure helpers for GEDCOM undo v418 (AC3 snapshot + AC4 token).
//
// No I/O: snapshot path building, SQLite database URL
// normalization, and the error contract shape for the undo route.
// Consumer: server/index.ts (gedcom/apply and gedcom/undo routes).

import { randomBytes } from 'node:crypto';

/**
 * Snapshot file path for one apply: <dir>/<treeId>-<timestamp>-<4 hex>.db
 * The random suffix prevents collisions when two applies happen in the same millisecond.
 */
export function buildSnapshotPath(dir: string, treeId: string, nowMs: number): string {
  const randomHex = randomBytes(2).toString('hex');
  return `${dir}/${treeId}-${nowMs}-${randomHex}.db`;
}

/**
 * Converts a Prisma DATABASE_URL (e.g. `file:./prisma/dev.db`) into a
 * filesystem path accepted by better-sqlite3. A URL without the prefix is returned
 * as-is.
 */
export function parseDatabaseUrl(databaseUrl: string): string {
  return databaseUrl.startsWith('file:') ? databaseUrl.slice('file:'.length) : databaseUrl;
}

/** Contract error: the undo registry is past its TTL (HTTP 410). */
export function undoExpiredError(): { code: 'UNDO_EXPIRED' } {
  return { code: 'UNDO_EXPIRED' };
}

/** Contract error: the undo registry was already used / no longer exists (UNDO_GONE). */
export function undoConsumedError(): { code: 'UNDO_GONE' } {
  return { code: 'UNDO_GONE' };
}
