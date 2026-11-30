import { mkdtempSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  decryptEventPayload,
  encryptEventPayload,
} from './event-payload-cipher';
import {
  getDekByKeyId,
  getOrCreateDek,
  listKeyIds,
  rotateDek,
} from './family-key-store';

let keyDir: string;
let kel1DekHex: string;
let kel3DekLamaHex: string;

beforeAll(() => {
  process.env.STMG_MASTER_KEY = 'test-master-key-v422';
  keyDir = mkdtempSync(join(tmpdir(), 'v422-keys-'));
  process.env.STMG_KEY_DIR = keyDir;
});

afterAll(() => {
  delete process.env.STMG_KEY_DIR;
  rmSync(keyDir, { recursive: true, force: true });
});

describe('family-key-store', () => {
  it('(1) the first getOrCreateDek kel1 yields keyId k1 and a 32-byte dek', () => {
    const hasil = getOrCreateDek('kel1');
    expect(hasil.keyId).toBe('k1');
    expect(hasil.dek).toHaveLength(32);
    kel1DekHex = hasil.dek.toString('hex');
  });

  it('(2) a second call for the same treeId returns the same dek and keyId', () => {
    const hasil = getOrCreateDek('kel1');
    expect(hasil.keyId).toBe('k1');
    expect(hasil.dek.toString('hex')).toBe(kel1DekHex);
  });

  it('(3) treeId kel2 yields a dek different from kel1', () => {
    const hasil = getOrCreateDek('kel2');
    expect(hasil.keyId).toBe('k1');
    expect(hasil.dek.toString('hex')).not.toBe(kel1DekHex);
    expect(hasil.dek).toHaveLength(32);
  });

  it('(4) manual rotation renaming k1 to k9 then getOrCreateDek yields a monotonic k10', () => {
    renameSync(join(keyDir, 'kel2.k1.json'), join(keyDir, 'kel2.k9.json'));
    const hasil = getOrCreateDek('kel2');
    expect(hasil.keyId).toBe('k10');
    expect(hasil.dek).toHaveLength(32);
  });

  it('(5) the contents of kel1.k1.json contain neither the dek hex nor its base64', () => {
    const isi = readFileSync(join(keyDir, 'kel1.k1.json'), 'utf8');
    const dek = Buffer.from(kel1DekHex, 'hex');
    expect(isi).not.toContain(dek.toString('hex'));
    expect(isi).not.toContain(dek.toString('base64'));
  });

  it.runIf(process.platform !== 'win32')(
    '(6) key files have permission mode 0600 on POSIX',
    () => {
      const stat = statSync(join(keyDir, 'kel1.k1.json'));
      expect(stat.mode & 0o777).toBe(0o600);
    },
  );

  it('(7) an empty STMG_MASTER_KEY makes getOrCreateDek throw Error', () => {
    const lama = process.env.STMG_MASTER_KEY;
    delete process.env.STMG_MASTER_KEY;
    try {
      expect(() => getOrCreateDek('kel1')).toThrow(Error);
      expect(() => getOrCreateDek('kel1')).toThrow('STMG_MASTER_KEY must be set');
    } finally {
      process.env.STMG_MASTER_KEY = lama;
    }
  });

  it('(8) an invalid treeId makes getOrCreateDek throw Error', () => {
    expect(() => getOrCreateDek('bad/id')).toThrow(Error);
  });

  it('(9) listKeyIds kel2 is correctly ordered by ascending generation', () => {
    expect(listKeyIds('kel2')).toEqual(['k9', 'k10']);
  });

  it('(10) rotateDek kel3 yields a new generation k2 and a dek different from the previous active dek', () => {
    const lama = getOrCreateDek('kel3');
    kel3DekLamaHex = lama.dek.toString('hex');
    const hasil = rotateDek('kel3');
    expect(hasil.keyId).toBe('k2');
    expect(hasil.dek).toHaveLength(32);
    expect(hasil.dek.toString('hex')).not.toBe(kel3DekLamaHex);
  });

  it('(11) getOrCreateDek kel3 after rotateDek returns the new generation k2 with no gap', () => {
    const hasil = getOrCreateDek('kel3');
    expect(hasil.keyId).toBe('k2');
    expect(hasil.dek.toString('hex')).not.toBe(kel3DekLamaHex);
  });

  it('(12) getDekByKeyId kel3 for the old generation k1 still returns the same old dek', () => {
    const lama = getDekByKeyId('kel3', 'k1');
    expect(lama).not.toBeNull();
    if (lama === null) return;
    expect(lama.toString('hex')).toBe(kel3DekLamaHex);
  });

  it('(13) getDekByKeyId kel3 with an unknown keyId k99 returns null without throwing', () => {
    expect(getDekByKeyId('kel3', 'k99')).toBeNull();
  });

  it('(14) getDekByKeyId with an empty STMG_MASTER_KEY returns null without throwing', () => {
    const simpan = process.env.STMG_MASTER_KEY;
    delete process.env.STMG_MASTER_KEY;
    try {
      expect(getDekByKeyId('kel1', 'k1')).toBeNull();
    } finally {
      process.env.STMG_MASTER_KEY = simpan;
    }
  });

  it('(15) an event roundtrip with an old-generation dek still reads back after rotation', () => {
    const lama = getOrCreateDek('kel4');
    const stored = encryptEventPayload(lama.dek, lama.keyId, { isi: 'peserta' });
    const baru = rotateDek('kel4');
    expect(baru.keyId).toBe('k2');
    const dekLama = getDekByKeyId('kel4', lama.keyId);
    expect(dekLama).not.toBeNull();
    if (dekLama === null) return;
    const terbaca = decryptEventPayload(dekLama, lama.keyId, stored);
    expect(terbaca.legacy).toBe(false);
    expect(terbaca.payload).toEqual({ isi: 'peserta' });
  });
});
