/**
 * Local type declaration for `better-sqlite3` v12.
 *
 * This runtime package ships no .d.ts file and `@types/better-sqlite3` is
 * not a repo devDependency, so without this declaration TypeScript treats
 * the module as an implicit `any` (TS7016).
 *
 * Scope is intentionally narrow: only the API the repo actually uses, namely
 * server/index.ts (snapshot restore), src/server/backup/backupRunner.ts
 * (backup), and src/lib/db/transaction-helper.ts (atomic transaction).
 * The shape follows the official better-sqlite3 documentation. There is no
 * `any` on the public surface; SQL query results are genuinely `unknown` and
 * narrowed by the caller.
 */
declare module 'better-sqlite3' {
  namespace BetterSqlite3 {
    /** Database constructor options. */
    interface Options {
      readonly?: boolean;
      fileMustExist?: boolean;
      timeout?: number;
      verbose?: (message?: unknown, ...additionalArgs: unknown[]) => void;
      nativeBinding?: string;
    }

    /** Backup progress metadata passed to the progress callback. */
    interface BackupMetadata {
      totalPages: number;
      remainingPages: number;
    }

    /** Result of a writing statement (run). */
    interface RunResult {
      changes: number;
      lastInsertRowid: number | bigint;
    }

    /** Column entry in the `columns()` result. */
    interface ColumnDefinition {
      name: string;
      column: string | null;
      table: string | null;
      database: string | null;
      type: string | null;
    }

    /**
     * Compiled statement. Bind parameters are typed `unknown` because
     * better-sqlite3 accepts positional and named parameters; callers
     * narrow the result type via a cast, matching the repo pattern.
     */
    interface Statement {
      readonly source: string;
      readonly reader: boolean;
      readonly readonly: boolean;
      run(...params: unknown[]): RunResult;
      get(...params: unknown[]): unknown;
      all(...params: unknown[]): unknown[];
      iterate(...params: unknown[]): IterableIterator<unknown>;
      pluck(toggle?: boolean): Statement;
      raw(toggle?: boolean): Statement;
      expand(toggle?: boolean): Statement;
      safeIntegers(toggle?: boolean): Statement;
      columns(): ColumnDefinition[];
    }

    /**
     * Transaction function returned by `db.transaction(fn)`: calling it wraps
     * fn in BEGIN/COMMIT/ROLLBACK, and the *deferred/immediate/exclusive*
     * variants pick the BEGIN mode. Nested calls become SAVEPOINTs.
     */
    interface Transaction<F extends (...args: never[]) => unknown> {
      (...args: Parameters<F>): ReturnType<F>;
      deferred(): Transaction<F>;
      immediate(): Transaction<F>;
      exclusive(): Transaction<F>;
      readonly database: Database;
      readonly default: Transaction<F>;
    }

    /** Synchronous SQLite database connection. */
    interface Database {
      readonly name: string;
      readonly open: boolean;
      readonly inTransaction: boolean;
      readonly memory: boolean;
      readonly readonly: boolean;
      prepare(source: string): Statement;
      exec(source: string): Database;
      pragma(source: string, options?: { simple?: boolean }): unknown;
      transaction<F extends (...args: never[]) => unknown>(fn: F): Transaction<F>;
      backup(
        destination: string,
        options?: { progress?: (info: BackupMetadata) => number },
      ): Promise<BackupMetadata>;
      close(): Database;
      defaultSafeIntegers(toggle?: boolean): Database;
      unsafeMode(toggle?: boolean): Database;
      loadExtension(path: string): Database;
    }
  }

  /** Module value shape: constructor plus type namespace. */
  interface BetterSqlite3Constructor {
    new (filename?: string | Buffer, options?: BetterSqlite3.Options): BetterSqlite3.Database;
    (filename?: string | Buffer, options?: BetterSqlite3.Options): BetterSqlite3.Database;
    prototype: BetterSqlite3.Database;
  }

  const BetterSqlite3: BetterSqlite3Constructor;
  export = BetterSqlite3;
}
