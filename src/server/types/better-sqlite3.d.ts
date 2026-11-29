/**
 * Deklarasi tipe lokal untuk `better-sqlite3` v12.
 *
 * Paket runtime ini tidak mengirim file .d.ts dan `@types/better-sqlite3`
 * bukan devDependency repo, sehingga tanpa deklarasi ini TypeScript
 * memperlakukan modulnya sebagai `any` implisit (TS7016).
 *
 * Lingkup sengaja sempit: hanya API yang benar-benar dipakai repo, yaitu
 * server/index.ts (snapshot restore), src/server/backup/backupRunner.ts
 * (backup), dan src/lib/db/transaction-helper.ts (transaksi atomik).
 * Bentuk mengikuti dokumentasi resmi better-sqlite3. Tidak ada `any` di
 * permukaan publik; hasil query SQL memang `unknown` dan dipersempit
 * pemanggil.
 */
declare module 'better-sqlite3' {
  namespace BetterSqlite3 {
    /** Opsi konstruktor Database. */
    interface Options {
      readonly?: boolean;
      fileMustExist?: boolean;
      timeout?: number;
      verbose?: (message?: unknown, ...additionalArgs: unknown[]) => void;
      nativeBinding?: string;
    }

    /** Metadata progres backup yang dikirim ke callback progress. */
    interface BackupMetadata {
      totalPages: number;
      remainingPages: number;
    }

    /** Hasil statement yang menulis (run). */
    interface RunResult {
      changes: number;
      lastInsertRowid: number | bigint;
    }

    /** Kolom pada hasil `columns()`. */
    interface ColumnDefinition {
      name: string;
      column: string | null;
      table: string | null;
      database: string | null;
      type: string | null;
    }

    /**
     * Statement yang sudah dikompilasi. Parameter bind bertipe `unknown`
     * karena better-sqlite3 menerima posisional maupun bernama; pemanggil
     * yang menyempitkan tipe hasil lewat cast seperti pola repo.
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
     * Fungsi transaksi hasil `db.transaction(fn)`: memanggilnya membungkus
     * fn dengan BEGIN/COMMIT/ROLLBACK, dan varian *deferred/immediate/
     * exclusive* memilih mode BEGIN. Nested call menjadi SAVEPOINT.
     */
    interface Transaction<F extends (...args: never[]) => unknown> {
      (...args: Parameters<F>): ReturnType<F>;
      deferred(): Transaction<F>;
      immediate(): Transaction<F>;
      exclusive(): Transaction<F>;
      readonly database: Database;
      readonly default: Transaction<F>;
    }

    /** Koneksi database SQLite sinkron. */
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

  /** Bentuk nilai modul: konstruktor sekaligus namespace tipe. */
  interface BetterSqlite3Constructor {
    new (filename?: string | Buffer, options?: BetterSqlite3.Options): BetterSqlite3.Database;
    (filename?: string | Buffer, options?: BetterSqlite3.Options): BetterSqlite3.Database;
    prototype: BetterSqlite3.Database;
  }

  const BetterSqlite3: BetterSqlite3Constructor;
  export = BetterSqlite3;
}
