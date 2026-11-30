# event-backfill-io

IO execution layer for backfilling event payloads to the v2 format. This module
is the bridge between the pure `planBackfillBatch` planner (event-backfill-plan.ts)
and the database via Prisma. Every crypto decision lives in the pure layer; this
module only does queries, transactions, and progress reporting.

## Usage from an admin script

```ts
import {
  getDekByKeyId,
  getOrCreateDek,
} from '@/lib/crypto/family-key-store';
import { runBackfillIo } from '@/lib/crypto/event-backfill-io';

const summary = await runBackfillIo({
  prisma,
  // Omitted means the default 200, clamped to a maximum of 999.
  chunkSize: 200,
  // DEK specific to each keyId, for v1 rows and re-encryption results.
  resolveDek: (keyId) => getDekByKeyId(treeId, keyId),
  // The tree's active key for legacy rows without a keyId. Wrapped in
  // try/catch so a key-store failure does not fail the run; it just returns
  // null and the row is recorded as tree_missing in errorDetails.
  resolveTreeKey: (treeId) => {
    try {
      return getOrCreateDek(treeId);
    } catch {
      return null;
    }
  },
  // Optional: progress after each chunk completes.
  onProgress: (s) => {
    console.log(
      `total=${s.totalRows} encrypted=${s.encrypted} skipped=${s.skipped} errors=${s.errors}`,
    );
  },
});

console.log(JSON.stringify(summary.errorDetails, null, 2));
```

`resolveDek` wiring note: the module signature asks for `(keyId) => Buffer | null`
so the treeId has to come from the row context. When the backfill runs per tree,
bind treeId through a closure as in the example above and run runBackfillIo once
per tree. `getDekByKeyId` already returns null instead of throwing for a missing key.

## Chunk

- Default 200 rows per chunk, clamped to a maximum of 999.
- Candidate queries use cursor pagination: `orderBy id asc`, `cursor` set to the
  previous chunk's last id, `take chunkSize`, not skip/offset, which is safe for
  data that changes during the run.
- All Event chunks are processed first, then all LifeEvent chunks, with one
  combined summary.
- Candidates: `payloadJson` that does not start with `v2:`, so a re-run is
  idempotent.

## Transactions and retry

- One chunk's updates are sent as ONE `prisma.$transaction(arrayUpdates,
  { timeout: 30000, maxWait: 5000 })`.
- P2034 write-conflict errors are retried manually up to 3 times with the same
  chunk.
- A chunk's final failure does not fail the run: every rowId of that chunk goes
  into `errorDetails` with a short reason of at most 120 characters, with no
  payload content and no key material, and the run continues to the next chunk.
- `onProgress` is called after each chunk completes with a copy of the running summary.

## Error reasons in errorDetails

- `tree_missing`: treeId is null or empty, or resolveTreeKey returns null.
- `memberId_missing`: the Event payload is valid but the memberId field is not a
  non-empty string, or the LifeEvent memberId column is empty.
- `legacy_invalid_json`: the legacy Event payload failed JSON.parse.
- `dek_missing`: resolveDek returned null for the row's keyId.
- `envelope_corrupt`: the v1 envelope failed to decrypt or its format is corrupt.
- `tx_error_<CODE>`: the chunk transaction failed permanently.

## Security

No payload, ciphertext, or key material ever reaches a log or errorDetails, only
reason codes and rowId. This file is the only IO point in the backfill flow;
planBackfillBatch stays pure and easy to test separately.
