import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { DEK_LENGTH_BYTES } from './field-cipher';
import {
  decryptEventPayload,
  encryptEventPayload,
  encryptEventPayloadV2,
} from './event-payload-cipher';
import {
  planBackfillBatch,
  type BackfillOp,
  type BackfillRow,
} from './event-backfill-plan';

const KEY_ID = 'dek-2026-10';
const dek = (): Buffer => randomBytes(DEK_LENGTH_BYTES);

// Simple resolver: one keyId maps to one fixed DEK per test.
const resolverDari = (keyId: string, kunci: Buffer) => (dicari: string) =>
  dicari === keyId ? kunci : null;

const encryptOps = (ops: BackfillOp[]) =>
  ops.filter((op): op is Extract<BackfillOp, { kind: 'encrypt' }> => op.kind === 'encrypt');

const errorOps = (ops: BackfillOp[]) =>
  ops.filter((op): op is Extract<BackfillOp, { kind: 'error' }> => op.kind === 'error');

const baris = (
  id: string,
  memberId: string,
  keyId: string,
  stored: string,
): BackfillRow => ({ id, memberId, keyId, stored });

describe('planBackfillBatch', () => {
  it('1. v1 is upgraded to v2 with AAD binding keyId+memberId, nextStored verified by decrypting back', () => {
    const kunci = dek();
    const payload = { jenis: 'node.updated', nama: 'Silalahi' };
    const storedV1 = encryptEventPayload(kunci, KEY_ID, payload);
    const ops = planBackfillBatch(
      [baris('e-1', 'm-77', KEY_ID, storedV1)],
      resolverDari(KEY_ID, kunci),
    );
    expect(ops).toHaveLength(1);
    const op = encryptOps(ops)[0];
    expect(op.rowId).toBe('e-1');
    expect(op.memberId).toBe('m-77');
    expect(op.keyId).toBe(KEY_ID);
    expect(op.nextStored.startsWith('v2:')).toBe(true);
    // Decrypting back with the memberId-bound AAD yields the original payload
    // and the version 2 marker, proving the AAD is really bound.
    const balik = decryptEventPayload(kunci, KEY_ID, op.nextStored, {
      memberId: 'm-77',
    });
    expect(balik.payload).toEqual(payload);
    expect(balik.legacy).toBe(false);
    expect(balik.version).toBe(2);
  });

  it('2. plain legacy JSON is upgraded to v2', () => {
    const kunci = dek();
    const payload = { jenis: 'legacy', catatan: 'data lama' };
    const storedLegacy = JSON.stringify(payload);
    const ops = planBackfillBatch(
      [baris('e-2', 'm-8', KEY_ID, storedLegacy)],
      resolverDari(KEY_ID, kunci),
    );
    const op = encryptOps(ops);
    expect(op).toHaveLength(1);
    expect(op[0].nextStored.startsWith('v2:')).toBe(true);
    const balik = decryptEventPayload(kunci, KEY_ID, op[0].nextStored, {
      memberId: 'm-8',
    });
    expect(balik.payload).toEqual(payload);
    expect(balik.version).toBe(2);
  });

  it('3. a v2 row run twice yields no ops (idempotent)', () => {
    const kunci = dek();
    const payload = { jenis: 'sudah.v2' };
    const storedV2 = encryptEventPayloadV2(kunci, KEY_ID, 'm-9', payload);
    const rows = [baris('e-3', 'm-9', KEY_ID, storedV2)];
    const resolve = resolverDari(KEY_ID, kunci);
    const pertama = planBackfillBatch(rows, resolve);
    const kedua = planBackfillBatch(rows, resolve);
    expect(pertama).toEqual([]);
    expect(kedua).toEqual([]);
    expect(pertama).toEqual(kedua);
  });

  it('4. a null dek resolver yields a dek_missing error op without throwing', () => {
    const storedV1 = encryptEventPayload(dek(), KEY_ID, { jenis: 'x' });
    const ops = planBackfillBatch(
      [baris('e-4', 'm-1', KEY_ID, storedV1)],
      () => null,
    );
    expect(ops).toHaveLength(1);
    expect(ops[0]).toEqual({
      kind: 'error',
      rowId: 'e-4',
      reason: 'dek_missing',
    });
  });

  it('5. corrupt legacy JSON yields a legacy_invalid_json error op without throwing', () => {
    const kunci = dek();
    const ops = planBackfillBatch(
      [baris('e-5', 'm-2', KEY_ID, '{bukan json valid')],
      resolverDari(KEY_ID, kunci),
    );
    expect(ops).toHaveLength(1);
    expect(ops[0]).toEqual({
      kind: 'error',
      rowId: 'e-5',
      reason: 'legacy_invalid_json',
    });
  });

  it('6. a tampered v1 envelope yields an envelope_corrupt error op without throwing', () => {
    const kunci = dek();
    const storedV1 = encryptEventPayload(kunci, KEY_ID, { jenis: 'x' });
    // Tamper the last ciphertext segment without breaking the 5-segment structure.
    const segmen = storedV1.split(':');
    const cipher = Buffer.from(segmen[4], 'base64');
    cipher[0] = cipher[0] ^ 0xff;
    segmen[4] = cipher.toString('base64');
    const tampered = segmen.join(':');
    const ops = planBackfillBatch(
      [baris('e-6', 'm-3', KEY_ID, tampered)],
      resolverDari(KEY_ID, kunci),
    );
    expect(ops).toHaveLength(1);
    expect(ops[0]).toEqual({
      kind: 'error',
      rowId: 'e-6',
      reason: 'envelope_corrupt',
    });
  });

  it('7. two rows with different fates in one batch: one encrypt, one v2 skip', () => {
    const kunci = dek();
    const payload = { jenis: 'campuran' };
    const storedV1 = encryptEventPayload(kunci, KEY_ID, payload);
    const storedV2 = encryptEventPayloadV2(kunci, KEY_ID, 'm-11', {
      jenis: 'sudah.v2',
    });
    const ops = planBackfillBatch(
      [
        baris('e-7a', 'm-10', KEY_ID, storedV1),
        baris('e-7b', 'm-11', KEY_ID, storedV2),
      ],
      resolverDari(KEY_ID, kunci),
    );
    // Only the v1 row produces an op; the v2 row is silent.
    expect(ops).toHaveLength(1);
    expect(errorOps(ops)).toHaveLength(0);
    const op = encryptOps(ops)[0];
    expect(op.rowId).toBe('e-7a');
    expect(op.nextStored.startsWith('v2:')).toBe(true);
    const balik = decryptEventPayload(kunci, KEY_ID, op.nextStored, {
      memberId: 'm-10',
    });
    expect(balik.payload).toEqual(payload);
    expect(balik.version).toBe(2);
  });
});
