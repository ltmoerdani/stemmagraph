#!/usr/bin/env node
/**
 * Restore verification v407 AC4: proof that a backup file can actually be
 * opened and contains identical data. Creates a temporary source database
 * with one two-row test table, runs runBackup into a temporary folder, then
 * opens the result file with better-sqlite3 and compares row contents.
 * Exit 0 when identical, exit 1 when it fails.
 *
 * Usage: npx tsx scripts/verify-restore.mjs
 * No new dependencies: node:builtin + the better-sqlite3 already present.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');

const SEED_ROWS = [
  { id: 1, nama: 'Adi Putra', tahun: 1945 },
  { id: 2, nama: 'Bondan Sakti', tahun: 1960 },
];

function fail(msg) {
  console.error(`[verify-restore] FAILED: ${msg}`);
  process.exit(1);
}

async function main() {
  const work = mkdtempSync(path.join(tmpdir(), 'stg-verify-restore-'));
  const srcDb = path.join(work, 'sumber.db');
  const backupDir = path.join(work, 'backups');

  // 1. Source database with the test data
  const src = new Database(srcDb);
  src.exec('CREATE TABLE uji_restore (id INTEGER PRIMARY KEY, nama TEXT NOT NULL, tahun INTEGER NOT NULL)');
  const ins = src.prepare('INSERT INTO uji_restore (id, nama, tahun) VALUES (?, ?, ?)');
  for (const r of SEED_ROWS) ins.run(r.id, r.nama, r.tahun);
  src.close();

  // 2. Backup via the production runner (real code, not a stand-in)
  const { runBackup } = await import('../src/server/backup/backupRunner.ts').catch(() => ({}));
  if (!runBackup) fail('runBackup could not be imported (run through tsx if needed)');
  const res = await runBackup({ dbPath: srcDb, backupDir, keep: 14 });
  if (!res.ok) fail(`runBackup failed: ${res.error ?? 'no message'}`);
  console.log(`[verify-restore] backup created: ${res.path}`);

  // 3. Open the result file and compare contents
  const dst = new Database(res.path, { readonly: true });
  const rows = dst.prepare('SELECT id, nama, tahun FROM uji_restore ORDER BY id').all();
  dst.close();
  const same = rows.length === SEED_ROWS.length
    && rows.every((r, i) => r.id === SEED_ROWS[i].id && r.nama === SEED_ROWS[i].nama && r.tahun === SEED_ROWS[i].tahun);
  if (!same) fail(`contents differ: ${JSON.stringify(rows)}`);

  console.log(`[verify-restore] PASSED: ${rows.length} rows identical between source and backup`);
  rmSync(work, { recursive: true, force: true });
  process.exit(0);
}

main().catch((e) => fail(e?.message ?? String(e)));
