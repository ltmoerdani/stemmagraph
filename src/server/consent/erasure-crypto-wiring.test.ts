import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  encryptEventForWrite,
  filterEventsByMember,
  resolveTreeIdForMember,
  resolveDekOrNull,
  resolveDekForKeyId,
  listMemberEventRows,
  type ErasureCryptoPrismaClient,
} from './erasure-crypto-wiring';
import { getOrCreateDek, rotateDek } from '../../lib/crypto/family-key-store';
import {
  decryptEventPayload,
  encryptEventPayload,
  encryptEventPayloadV2,
} from '../../lib/crypto/event-payload-cipher';

/**
 * Erasure crypto wiring tests (GOAL v422 SLICE 2C part 1). Structural Prisma
 * is mocked in-memory and keys are pointed at a temporary directory so the
 * test never touches the repo's .keys-data. Coverage: treeId resolution,
 * fail-open without env, encrypted round-trip, legacy passthrough, member
 * filtering, tampered rows, and encrypted rows without a DEK being skipped
 * without throwing.
 */

const TREE_ID = 'tree1';
const MEMBER_ID = 'm1';

// Minimal prisma mock: wiring only needs familyMember.findUnique.
function buildMockPrisma(
  member: { treeId?: string } | null,
): ErasureCryptoPrismaClient {
  return {
    familyMember: {
      findUnique: vi.fn(async () => member),
    },
  };
}

describe('resolveTreeIdForMember', () => {
  it('returns null when the member does not exist', async () => {
    const prisma = buildMockPrisma(null);
    await expect(resolveTreeIdForMember(prisma, MEMBER_ID)).resolves.toBeNull();
    expect(prisma.familyMember.findUnique).toHaveBeenCalledWith({
      where: { id: MEMBER_ID },
      select: { treeId: true },
    });
  });

  it('returns null when treeId is empty', async () => {
    const prisma = buildMockPrisma({ treeId: '' });
    await expect(resolveTreeIdForMember(prisma, MEMBER_ID)).resolves.toBeNull();
  });

  it('normal path returns the member treeId', async () => {
    const prisma = buildMockPrisma({ treeId: 't9' });
    await expect(resolveTreeIdForMember(prisma, MEMBER_ID)).resolves.toBe('t9');
  });
});

describe('encryptEventForWrite', () => {
  let keyDir = '';
  let originalMaster: string | undefined;

  beforeEach(() => {
    keyDir = mkdtempSync(join(tmpdir(), 'stmg-erasure-crypto-'));
    originalMaster = process.env.STMG_MASTER_KEY;
    process.env.STMG_KEY_DIR = keyDir;
  });

  afterEach(() => {
    if (originalMaster === undefined) {
      delete process.env.STMG_MASTER_KEY;
    } else {
      process.env.STMG_MASTER_KEY = originalMaster;
    }
    delete process.env.STMG_KEY_DIR;
    rmSync(keyDir, { recursive: true, force: true });
  });

  it('fail-open without env: plaintext JSON with encrypted false', () => {
    delete process.env.STMG_MASTER_KEY;
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const payload = { memberId: MEMBER_ID, note: 'isi sensitif' };
    try {
      const result = encryptEventForWrite(TREE_ID, payload);
      expect(result.encrypted).toBe(false);
      expect(result.stored).toBe(JSON.stringify(payload));
      expect(warnSpy).toHaveBeenCalledOnce();
      // The warning must not include the payload contents.
      const warnText = warnSpy.mock.calls.map((c) => String(c[0])).join(' ');
      expect(warnText).not.toContain('isi sensitif');
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('encrypted round-trip with a random 32-byte master key', () => {
    process.env.STMG_MASTER_KEY = randomBytes(32).toString('hex');
    const payload = { memberId: MEMBER_ID, action: 'erase', n: 42 };
    const result = encryptEventForWrite(TREE_ID, payload);
    expect(result.encrypted).toBe(true);
    expect(result.stored.startsWith('v1:')).toBe(true);

    const { dek, keyId } = getOrCreateDek(TREE_ID);
    const decrypted = decryptEventPayload(dek, keyId, result.stored);
    expect(decrypted.legacy).toBe(false);
    expect(decrypted.payload).toEqual(payload);
  });
});

describe('filterEventsByMember', () => {
  const dek = randomBytes(32);
  const keyId = 'k1';

  const encRow = (payload: unknown) => ({
    type: 'consent.granted',
    payloadJson: encryptEventPayload(dek, keyId, payload),
  });
  const legacyRow = (payload: unknown) => ({
    type: 'consent.granted',
    payloadJson: JSON.stringify(payload),
  });

  it('legacy plaintext row passes through without a DEK', () => {
    const rowM1 = legacyRow({ memberId: MEMBER_ID, a: 1 });
    const rowM2 = legacyRow({ memberId: 'm2', a: 2 });
    const result = filterEventsByMember([rowM1, rowM2], null, keyId, MEMBER_ID);
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(rowM1);
    expect(result[0].payloadJson).toBe(rowM1.payloadJson);
  });

  it('encrypted row is filtered correctly, the original payloadJson is preserved', () => {
    const rowM1 = encRow({ memberId: MEMBER_ID, a: 1 });
    const rowM2 = encRow({ memberId: 'm2', a: 2 });
    const result = filterEventsByMember([rowM1, rowM2], dek, keyId, MEMBER_ID);
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(rowM1);
    expect(result[0].payloadJson).toBe(rowM1.payloadJson);
    expect(result[0].payloadJson.startsWith('v1:')).toBe(true);
  });

  it('tampered row is skipped without throwing, other rows still pass', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const intact = encRow({ memberId: MEMBER_ID, a: 1 }).payloadJson;
    // Corrupt the last 4 characters of the cipher segment so the GCM auth tag fails.
    const tampered = intact.slice(0, -4) + 'AAAA';
    expect(tampered).not.toBe(intact);
    const rowGood = legacyRow({ memberId: MEMBER_ID, a: 9 });
    try {
      const result = filterEventsByMember(
        [
          { type: 'consent.granted', payloadJson: tampered },
          rowGood,
        ],
        dek,
        keyId,
        MEMBER_ID,
      );
      expect(result).toHaveLength(1);
      expect(result[0]).toBe(rowGood);
      expect(errorSpy).toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('encrypted row with a null dek is skipped', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const rowEnc = encRow({ memberId: MEMBER_ID, a: 1 });
    try {
      const result = filterEventsByMember([rowEnc], null, keyId, MEMBER_ID);
      expect(result).toHaveLength(0);
      expect(errorSpy).toHaveBeenCalledOnce();
    } finally {
      errorSpy.mockRestore();
    }
  });
});

describe('resolveDekOrNull', () => {
  let keyDir = '';
  let originalMaster: string | undefined;

  beforeEach(() => {
    keyDir = mkdtempSync(join(tmpdir(), 'stmg-erasure-crypto-'));
    originalMaster = process.env.STMG_MASTER_KEY;
    process.env.STMG_KEY_DIR = keyDir;
  });

  afterEach(() => {
    if (originalMaster === undefined) {
      delete process.env.STMG_MASTER_KEY;
    } else {
      process.env.STMG_MASTER_KEY = originalMaster;
    }
    delete process.env.STMG_KEY_DIR;
    rmSync(keyDir, { recursive: true, force: true });
  });

  it('success: returns dek and keyId when the master key is available', () => {
    process.env.STMG_MASTER_KEY = randomBytes(32).toString('hex');
    const resolved = resolveDekOrNull(TREE_ID);
    expect(resolved).not.toBeNull();
    expect(resolved?.dek.length).toBe(32);
    expect(resolved?.keyId).toBe('k1');
    // Consistent with getOrCreateDek for the same treeId.
    const direct = getOrCreateDek(TREE_ID);
    expect(resolved?.dek.equals(direct.dek)).toBe(true);
    expect(resolved?.keyId).toBe(direct.keyId);
  });

  it('null on failure: an empty master key does not throw', () => {
    delete process.env.STMG_MASTER_KEY;
    expect(resolveDekOrNull(TREE_ID)).toBeNull();
  });

  it('null when treeId does not match the pattern', () => {
    process.env.STMG_MASTER_KEY = randomBytes(32).toString('hex');
    expect(resolveDekOrNull('tree invalid!')).toBeNull();
  });
});

describe('listMemberEventRows', () => {
  const dek = randomBytes(32);
  const keyId = 'k1';

  const encRow = (payload: unknown) => ({
    type: 'erasure.requested',
    payloadJson: encryptEventPayload(dek, keyId, payload),
  });
  const legacyRow = (payload: unknown) => ({
    type: 'erasure.requested',
    payloadJson: JSON.stringify(payload),
  });

  it('encrypted row owned by the member is returned as plaintext JSON', () => {
    const rowM1 = encRow({ memberId: MEMBER_ID, note: 'rahasia' });
    const result = listMemberEventRows([rowM1], dek, keyId, MEMBER_ID);
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('erasure.requested');
    expect(result[0].payloadJson.startsWith('v1:')).toBe(false);
    expect(JSON.parse(result[0].payloadJson)).toEqual({
      memberId: MEMBER_ID,
      note: 'rahasia',
    });
  });

  it('encrypted row not owned by the member is skipped', () => {
    const rowM2 = encRow({ memberId: 'm2', note: 'orang lain' });
    const result = listMemberEventRows([rowM2], dek, keyId, MEMBER_ID);
    expect(result).toHaveLength(0);
  });

  it('v1 row with a null dek is skipped with console.error', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const rowEnc = encRow({ memberId: MEMBER_ID, a: 1 });
    try {
      const result = listMemberEventRows([rowEnc], null, keyId, MEMBER_ID);
      expect(result).toHaveLength(0);
      expect(errorSpy).toHaveBeenCalledOnce();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('legacy row owned by the member passes through unchanged with the original payloadJson', () => {
    const rowLegacy = legacyRow({ memberId: MEMBER_ID, a: 1 });
    const result = listMemberEventRows([rowLegacy], dek, keyId, MEMBER_ID);
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(rowLegacy);
    expect(result[0].payloadJson).toBe(rowLegacy.payloadJson);
  });

  it('legacy row that is not valid JSON is skipped with console.error', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const rowBroken = { type: 'erasure.requested', payloadJson: 'bukan json' };
    const rowGood = legacyRow({ memberId: MEMBER_ID, a: 2 });
    try {
      const result = listMemberEventRows(
        [rowBroken, rowGood],
        dek,
        keyId,
        MEMBER_ID,
      );
      expect(result).toHaveLength(1);
      expect(result[0]).toBe(rowGood);
      expect(errorSpy).toHaveBeenCalledOnce();
    } finally {
      errorSpy.mockRestore();
    }
  });
});

// Multi-key read cases v423 slice 3b1: the keyId is read from the row
// envelope so events written under an older key generation still read back
// through a per-keyId DEK resolver, falling back to the dek/keyId parameter
// pair.
describe('multi-key read with a per-keyId DEK resolver', () => {
  let keyDir = '';
  let originalMaster: string | undefined;
  let originalKeyDir: string | undefined;

  beforeEach(() => {
    keyDir = mkdtempSync(join(tmpdir(), 'stmg-erasure-crypto-multikey-'));
    originalMaster = process.env.STMG_MASTER_KEY;
    originalKeyDir = process.env.STMG_KEY_DIR;
    process.env.STMG_KEY_DIR = keyDir;
  });

  afterEach(() => {
    if (originalMaster === undefined) {
      delete process.env.STMG_MASTER_KEY;
    } else {
      process.env.STMG_MASTER_KEY = originalMaster;
    }
    if (originalKeyDir === undefined) {
      delete process.env.STMG_KEY_DIR;
    } else {
      process.env.STMG_KEY_DIR = originalKeyDir;
    }
    rmSync(keyDir, { recursive: true, force: true });
  });

  it('(a) two rows with different keyIds from a rotation read back in one listMemberEventRows call', () => {
    process.env.STMG_MASTER_KEY = randomBytes(32).toString('hex');
    const lama = getOrCreateDek(TREE_ID);
    expect(lama.keyId).toBe('k1');
    const baru = rotateDek(TREE_ID);
    expect(baru.keyId).toBe('k2');
    const rowLama = {
      type: 'erasure.requested',
      payloadJson: encryptEventPayload(lama.dek, lama.keyId, {
        memberId: MEMBER_ID,
        gen: 1,
      }),
    };
    const rowBaru = {
      type: 'erasure.requested',
      payloadJson: encryptEventPayload(baru.dek, baru.keyId, {
        memberId: MEMBER_ID,
        gen: 2,
      }),
    };
    const resolver = resolveDekForKeyId(TREE_ID);
    const result = listMemberEventRows(
      [rowLama, rowBaru],
      baru.dek,
      baru.keyId,
      MEMBER_ID,
      resolver,
    );
    expect(result).toHaveLength(2);
    expect(JSON.parse(result[0].payloadJson)).toEqual({
      memberId: MEMBER_ID,
      gen: 1,
    });
    expect(JSON.parse(result[1].payloadJson)).toEqual({
      memberId: MEMBER_ID,
      gen: 2,
    });
  });

  it('(b) resolver null for an unknown keyId: skipped without crashing, the legacy fallback still reads', () => {
    process.env.STMG_MASTER_KEY = randomBytes(32).toString('hex');
    // Make sure k1 exists on disk; k99 is deliberately never created.
    getOrCreateDek(TREE_ID);
    const dekLiar = randomBytes(32);
    const rowMisterius = {
      type: 'erasure.requested',
      payloadJson: encryptEventPayload(dekLiar, 'k99', {
        memberId: MEMBER_ID,
        n: 7,
      }),
    };
    const resolver = resolveDekForKeyId(TREE_ID);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      // Without a dek param: the row is skipped with console.error, no throw.
      const skipped = listMemberEventRows(
        [rowMisterius],
        null,
        'k1',
        MEMBER_ID,
        resolver,
      );
      expect(skipped).toHaveLength(0);
      expect(errorSpy).toHaveBeenCalled();
      // With a matching dek param and keyId param: the legacy fallback path.
      errorSpy.mockClear();
      const fallback = listMemberEventRows(
        [rowMisterius],
        dekLiar,
        'k99',
        MEMBER_ID,
        resolver,
      );
      expect(fallback).toHaveLength(1);
      expect(JSON.parse(fallback[0].payloadJson)).toEqual({
        memberId: MEMBER_ID,
        n: 7,
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('(c) filterEventsByMember with the resolver reads two key generations at once', () => {
    process.env.STMG_MASTER_KEY = randomBytes(32).toString('hex');
    const lama = getOrCreateDek(TREE_ID);
    const baru = rotateDek(TREE_ID);
    const rowLama = {
      type: 'consent.granted',
      payloadJson: encryptEventPayload(lama.dek, lama.keyId, {
        memberId: MEMBER_ID,
        gen: 1,
      }),
    };
    const rowBaru = {
      type: 'consent.granted',
      payloadJson: encryptEventPayload(baru.dek, baru.keyId, {
        memberId: MEMBER_ID,
        gen: 2,
      }),
    };
    const resolver = resolveDekForKeyId(TREE_ID);
    const result = filterEventsByMember(
      [rowLama, rowBaru],
      baru.dek,
      baru.keyId,
      MEMBER_ID,
      resolver,
    );
    expect(result).toHaveLength(2);
    expect(result[0]).toBe(rowLama);
    expect(result[1]).toBe(rowBaru);
    expect(result[0].payloadJson.startsWith('v1:')).toBe(true);
    expect(result[1].payloadJson.startsWith('v1:')).toBe(true);
  });

  it('v2 row with the resolver and a matching memberId reads back as plaintext JSON', () => {
    process.env.STMG_MASTER_KEY = randomBytes(32).toString('hex');
    const { dek, keyId } = getOrCreateDek(TREE_ID);
    const rowV2 = {
      type: 'erasure.requested',
      payloadJson: encryptEventPayloadV2(dek, keyId, MEMBER_ID, {
        memberId: MEMBER_ID,
        aad: true,
      }),
    };
    expect(rowV2.payloadJson.startsWith('v2:')).toBe(true);
    const resolver = resolveDekForKeyId(TREE_ID);
    const result = listMemberEventRows(
      [rowV2],
      dek,
      keyId,
      MEMBER_ID,
      resolver,
    );
    expect(result).toHaveLength(1);
    expect(JSON.parse(result[0].payloadJson)).toEqual({
      memberId: MEMBER_ID,
      aad: true,
    });
  });

  it('(d) v2 row with the wrong memberId is skipped without crashing, other rows still pass', () => {
    process.env.STMG_MASTER_KEY = randomBytes(32).toString('hex');
    const { dek, keyId } = getOrCreateDek(TREE_ID);
    const rowV2Salah = {
      type: 'erasure.requested',
      payloadJson: encryptEventPayloadV2(dek, keyId, MEMBER_ID, {
        memberId: MEMBER_ID,
        rahasia: 1,
      }),
    };
    const rowAman = {
      type: 'erasure.requested',
      payloadJson: JSON.stringify({ memberId: 'm9', aman: 2 }),
    };
    const resolver = resolveDekForKeyId(TREE_ID);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      // The caller memberId m9 differs from the MEMBER_ID used at encryption
      // time, so the GCM AAD must fail: the row is skipped, not a crash, and
      // the safe row still passes.
      const result = listMemberEventRows(
        [rowV2Salah, rowAman],
        dek,
        keyId,
        'm9',
        resolver,
      );
      expect(result).toHaveLength(1);
      expect(result[0]).toBe(rowAman);
      expect(errorSpy).toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });
});
