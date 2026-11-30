import { getOrCreateDek, getDekByKeyId } from '../../lib/crypto/family-key-store';
import {
  decryptEventPayload,
  encryptEventPayload,
} from '../../lib/crypto/event-payload-cipher';

/**
 * Shared crypto wiring helpers for the erasure IO layer (GOAL v422 SLICE 2C
 * part 1). Binds family-key-store and event-payload-cipher into a shape
 * ready for routes/schedulers: resolve a member's treeId from prisma,
 * encrypt events with controlled fail-open when the env is not ready, and
 * filter event rows per member with safe decryption (broken rows are
 * skipped, never thrown). Prisma is injected as a structural type, without
 * importing the concrete client. Since v423 slice 3b1, event rows with an
 * older-generation keyId remain readable through an optional per-keyId DEK
 * resolver. No em dashes.
 */

/** Minimal prisma shape for resolving a member's treeId. Structural, injected. */
export interface ErasureCryptoPrismaClient {
  familyMember: {
    findUnique(args: {
      where: { id: string };
      select?: { treeId?: boolean };
    }): Promise<{ treeId?: string } | null>;
  };
}

// DEK resolver keyed by keyId: returns the key Buffer or null when the
// keyId is unknown or the key cannot be read. Never throws.
export type DekForKeyIdResolver = (keyId: string) => Buffer | null;

// Per-keyId DEK resolver closure for one treeId: wraps getDekByKeyId in
// try/catch so it always returns null on failure, without ever creating a
// new key. Never logs key material.
export function resolveDekForKeyId(treeId: string): DekForKeyIdResolver {
  return (keyId: string): Buffer | null => {
    try {
      return getDekByKeyId(treeId, keyId);
    } catch {
      return null;
    }
  };
}

// Resolve the treeId that owns a member: null when the member does not
// exist or the treeId is empty. Identical to erasure-notify-wiring.ts.
export async function resolveTreeIdForMember(
  prisma: ErasureCryptoPrismaClient,
  memberId: string,
): Promise<string | null> {
  const member = await prisma.familyMember.findUnique({
    where: { id: memberId },
    select: { treeId: true },
  });
  if (member === null || !member.treeId) {
    return null;
  }
  return member.treeId;
}

// Encrypt an event for writing: when the DEK cannot be prepared (for
// example, STMG_MASTER_KEY is empty) the event is passed through as
// plaintext JSON with the encrypted flag false, controlled fail-open. A
// single-line console.warn that never includes the payload contents.
export function encryptEventForWrite(
  treeId: string,
  payload: unknown,
): { stored: string; encrypted: boolean } {
  let dek: Buffer;
  let keyId: string;
  try {
    const resolved = getOrCreateDek(treeId);
    dek = resolved.dek;
    keyId = resolved.keyId;
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : 'unknown error';
    console.warn(`Family event stored without encryption, DEK unavailable: ${reason}`);
    return { stored: JSON.stringify(payload), encrypted: false };
  }
  return {
    stored: encryptEventPayload(dek, keyId, payload),
    encrypted: true,
  };
}

// Check event ownership: the payload must be an object whose memberId field
// matches the parameter. Any other object, null, or primitive type is
// treated as belonging to no member.
function isEventForMember(payload: unknown, memberId: string): boolean {
  if (payload === null || typeof payload !== 'object') {
    return false;
  }
  return (payload as { memberId?: unknown }).memberId === memberId;
}

// Resolve the DEK for a treeId without throwing: wraps getOrCreateDek in
// try/catch, null on failure (for example, STMG_MASTER_KEY is empty or the
// key is corrupt on disk). Never logs the key contents or any derived
// material.
export function resolveDekOrNull(
  treeId: string,
): { dek: Buffer; keyId: string } | null {
  try {
    return getOrCreateDek(treeId);
  } catch {
    return null;
  }
}

// Pick the DEK and keyId for one encrypted row (v1: or v2: prefix).
// When the resolver is set, the keyId is read from that row's envelope and
// the DEK is looked up through the resolver; a null from the resolver means
// fall back to the dek and keyId parameters like the old path. Without a
// resolver, the existing behavior is preserved 100 percent. Returns null
// when both are absent.
function pilihDekForRow(
  payloadJson: string,
  dek: Buffer | null,
  keyId: string,
  resolveDekForKeyId?: DekForKeyIdResolver,
): { dek: Buffer; keyId: string } | null {
  if (resolveDekForKeyId === undefined) {
    return dek === null ? null : { dek, keyId };
  }
  const segments = payloadJson.split(':');
  if (segments.length !== 5) {
    return null;
  }
  const keyIdEnvelope = segments[1];
  const dekEnvelope = resolveDekForKeyId(keyIdEnvelope);
  if (dekEnvelope !== null) {
    return { dek: dekEnvelope, keyId: keyIdEnvelope };
  }
  return dek === null ? null : { dek, keyId };
}

// Decrypt one v1 or v2 encrypted row with the already-selected dek and keyId
// pair. v2 uses AAD binding on memberId, v1 without memberId. Throws on
// failure; skip handling lives in the caller.
function dekripsiRowTerenkripsi(
  dek: Buffer,
  keyId: string,
  stored: string,
  memberId: string,
): unknown {
  if (stored.startsWith('v2:')) {
    return decryptEventPayload(dek, keyId, stored, { memberId }).payload;
  }
  return decryptEventPayload(dek, keyId, stored).payload;
}

// Select and convert event rows per member to plaintext. Encrypted rows
// (v1: or v2: prefix) can only be read when a dek is available: with the
// optional resolver, the keyId is taken from that row's envelope so older
// key generations remain readable; without a resolver, the old path is used
// as is. If the dek is null or decryption fails, the row is skipped with
// console.error without leaking key material; on success, when the payload
// belongs to the member, the row is returned with payloadJson as the
// decrypted plaintext JSON. Legacy rows (no prefix) are parsed directly: an
// invalid JSON payload is skipped with console.error, and a payload that
// belongs to the member is returned as is with the original payloadJson.
export function listMemberEventRows(
  rows: Array<{ type: string; payloadJson: string }>,
  dek: Buffer | null,
  keyId: string,
  memberId: string,
  resolveDekForKeyId?: DekForKeyIdResolver,
): Array<{ type: string; payloadJson: string }> {
  const result: Array<{ type: string; payloadJson: string }> = [];
  for (const row of rows) {
    if (
      row.payloadJson.startsWith('v1:') ||
      row.payloadJson.startsWith('v2:')
    ) {
      const terpilih = pilihDekForRow(row.payloadJson, dek, keyId, resolveDekForKeyId);
      if (terpilih === null) {
        console.error(
          `Encrypted event row skipped, DEK unavailable for keyId ${keyId}`,
        );
        continue;
      }
      let payload: unknown;
      try {
        payload = dekripsiRowTerenkripsi(
          terpilih.dek,
          terpilih.keyId,
          row.payloadJson,
          memberId,
        );
      } catch (error) {
        const reason =
          error instanceof Error ? error.message : 'unknown error';
        console.error(`Encrypted event row failed to decrypt, skipped: ${reason}`);
        continue;
      }
      if (isEventForMember(payload, memberId)) {
        result.push({ type: row.type, payloadJson: JSON.stringify(payload) });
      }
      continue;
    }
    // Legacy plaintext: plain JSON without a prefix, parsed without a DEK.
    let legacyPayload: unknown;
    try {
      legacyPayload = JSON.parse(row.payloadJson) as unknown;
    } catch {
      console.error('Legacy event row is not valid JSON, skipped');
      continue;
    }
    if (isEventForMember(legacyPayload, memberId)) {
      result.push(row);
    }
  }
  return result;
}

// Filter event rows per member. Encrypted rows (v1: or v2: prefix) are
// supported multi-key through the optional per-keyId DEK resolver: the keyId
// is read from the row envelope, older generations remain readable, and it
// falls back to the dek param when the resolver returns nothing. Encrypted
// rows without a matching dek are skipped, and rows that fail decryption
// (tampered, AAD mismatch, broken format) are skipped with console.error
// without leaking key material. Legacy plaintext rows are parsed directly
// without a DEK. Rows that pass are included as is with the original
// payloadJson; row contents are never rewritten.
export function filterEventsByMember(
  rows: Array<{ type: string; payloadJson: string }>,
  dek: Buffer | null,
  keyId: string,
  memberId: string,
  resolveDekForKeyId?: DekForKeyIdResolver,
): Array<{ type: string; payloadJson: string }> {
  const result: Array<{ type: string; payloadJson: string }> = [];
  for (const row of rows) {
    if (
      row.payloadJson.startsWith('v1:') ||
      row.payloadJson.startsWith('v2:')
    ) {
      const terpilih = pilihDekForRow(row.payloadJson, dek, keyId, resolveDekForKeyId);
      if (terpilih === null) {
        console.error(
          `Encrypted event row skipped, DEK unavailable for keyId ${keyId}`,
        );
        continue;
      }
      let payload: unknown;
      try {
        payload = dekripsiRowTerenkripsi(
          terpilih.dek,
          terpilih.keyId,
          row.payloadJson,
          memberId,
        );
      } catch (error) {
        const reason =
          error instanceof Error ? error.message : 'unknown error';
        console.error(`Encrypted event row failed to decrypt, skipped: ${reason}`);
        continue;
      }
      if (isEventForMember(payload, memberId)) {
        result.push(row);
      }
      continue;
    }
    // Legacy plaintext: plain JSON without a prefix, parsed without a DEK.
    let legacyPayload: unknown;
    try {
      legacyPayload = JSON.parse(row.payloadJson) as unknown;
    } catch {
      console.error('Legacy event row is not valid JSON, skipped');
      continue;
    }
    if (isEventForMember(legacyPayload, memberId)) {
      result.push(row);
    }
  }
  return result;
}
