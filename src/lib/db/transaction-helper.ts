import Database from 'better-sqlite3';

/**
 * AC4 GOAL v419 phase 2: better-sqlite3 atomic transaction helper for multi-entity
 * writes (member + event + source). The official better-sqlite3 pattern:
 * db.transaction(fn) returns a function; calling it runs BEGIN,
 * COMMIT when fn finishes, and ROLLBACK automatically when fn throws an error.
 * A nested call inside another transaction automatically becomes a SAVEPOINT.
 * Fully synchronous: async callbacks are forbidden (premature commit).
 */
export function withAtomicTransaction<T>(
  db: Database.Database,
  fn: () => T
): T {
  const run = db.transaction(fn);
  return run();
}

/**
 * Immediate variant: takes the write lock from BEGIN IMMEDIATE so a deferred
 * upgrade deadlock is impossible; used for multi-entity writes.
 * The db.inTransaction guard in catch prevents a double forced rollback
 * (SQLITE_BUSY/SQLITE_FULL are surfaced as the original error message).
 */
export function withAtomicTransactionImmediate<T>(
  db: Database.Database,
  fn: () => T
): T {
  const run = db.transaction(fn).immediate();
  try {
    return run();
  } catch (e) {
    if (db.inTransaction) {
      try {
        db.exec('ROLLBACK');
      } catch (rollbackErr) {
        const original = e as Error;
        const rbMessage = (rollbackErr as Error).message;
        throw new Error(
          `${original.message} (rollback forced failed: ${rbMessage})`
        );
      }
    }
    throw e;
  }
}
