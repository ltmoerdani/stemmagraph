import {
  decryptEventPayload,
  encryptEventPayloadV2,
} from './event-payload-cipher';

// Event payload backfill planner: a PURE module, no fs, no env, no
// prisma, no IO. Functions only compute the list of operations; execution
// lives in another layer. There are no side effects and no key material is
// recorded anywhere.

// One event data row to be evaluated for backfill.
export type BackfillRow = {
  id: string;
  memberId: string;
  keyId: string;
  stored: string;
};

// DEK resolver per keyId; null means the key is not available right now.
export type DekResolver = (keyId: string) => Buffer | null;

// Planned operations: encrypt for rows being upgraded to v2, error for
// problematic rows. Healthy v2 rows produce no op.
export type BackfillOp =
  | {
      kind: 'encrypt';
      rowId: string;
      memberId: string;
      keyId: string;
      nextStored: string;
    }
  | {
      kind: 'error';
      rowId: string;
      reason: 'dek_missing' | 'legacy_invalid_json' | 'envelope_corrupt';
    };

// Build the backfill plan for one batch of rows. Rules per row:
// - stored without a v1:/v2: prefix: it is legacy JSON, the payload is parsed
//   then re-encrypted to v2. Corrupt JSON becomes a legacy_invalid_json error.
// - stored with a v2: prefix: already processed, skipped entirely with no op,
//   which also acts as the idempotence marker without a status column.
// - stored with a v1: prefix: decrypted without AAD then re-encrypted to v2
//   with AAD binding of keyId and memberId.
// - A missing DEK becomes a dek_missing error.
// - Envelope decryption failure becomes an envelope_corrupt error without crashing.
// The output order follows the input order, mapped 1:1 per problematic row.
export function planBackfillBatch(
  rows: BackfillRow[],
  resolveDek: DekResolver,
): BackfillOp[] {
  const ops: BackfillOp[] = [];
  for (const row of rows) {
    // A v2 row was processed before: skip it entirely, not even calling the
    // resolver, so the batch is idempotent and cheap to re-run.
    if (row.stored.startsWith('v2:')) {
      continue;
    }

    const dek = resolveDek(row.keyId);
    if (dek === null) {
      ops.push({ kind: 'error', rowId: row.id, reason: 'dek_missing' });
      continue;
    }

    if (!row.stored.startsWith('v1:')) {
      // Legacy path: plain JSON with no prefix. Parse here so a parse failure
      // never throws out of the planner.
      try {
        const payload = JSON.parse(row.stored) as unknown;
        ops.push({
          kind: 'encrypt',
          rowId: row.id,
          memberId: row.memberId,
          keyId: row.keyId,
          nextStored: encryptEventPayloadV2(
            dek,
            row.keyId,
            row.memberId,
            payload,
          ),
        });
      } catch {
        ops.push({
          kind: 'error',
          rowId: row.id,
          reason: 'legacy_invalid_json',
        });
      }
      continue;
    }

    // v1 path: decrypt the envelope without AAD then upgrade to v2. Integrity
    // or format failures are caught as envelope_corrupt, including a plaintext
    // inside the envelope that is not valid JSON, without leaking key material
    // because only the reason code is reported.
    try {
      const { payload } = decryptEventPayload(dek, row.keyId, row.stored);
      ops.push({
        kind: 'encrypt',
        rowId: row.id,
        memberId: row.memberId,
        keyId: row.keyId,
        nextStored: encryptEventPayloadV2(
          dek,
          row.keyId,
          row.memberId,
          payload,
        ),
      });
    } catch {
      // Every failure on the v1 path maps to envelope_corrupt: a GCM tag
      // mismatch, a corrupt format, or a plaintext that is not valid JSON.
      ops.push({ kind: 'error', rowId: row.id, reason: 'envelope_corrupt' });
    }
  }
  return ops;
}
