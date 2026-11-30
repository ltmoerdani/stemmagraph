# Batch Ops Outbox Contract (v112, slice 2A)

Status: interface-only. This document binds the endpoint shape for batch outbox
consumption, without a server implementation. Server execution follows in a
separate goal. TypeScript type source: `src/lib/offline/contract.ts`.

## 1. Purpose

Define the batch ops outbox endpoint contract so the client (offline modules:
outbox, flush, reconnect) and the server share an agreed shape for requests,
responses, and error semantics before implementation. Document status:
interface-only, without a server implementation. Server execution follows in a
separate goal.

## 2. Endpoint

```
POST /api/trees/:treeId/members/batch
Idempotency-Key: <UUID RFC 9562>
```

Header `Idempotency-Key` is MANDATORY and holds a UUID v4 (RFC 9562). One key
represents one batch, and its value equals the `batchKey` in the client outbox
module (`beginBatch()` produces `crypto.randomUUID()`).

## 3. Request Body

```json
{
  "ops": [
    { "kind": "member.add", "memberId": "m-101", "data": { "name": "Aria", "birth": "1970-04-12" } },
    { "kind": "member.update", "memberId": "m-102", "data": { "name": "Bimo" } },
    { "kind": "member.remove", "memberId": "m-103" }
  ]
}
```

`kind` is limited to `member.add`, `member.update`, `member.remove` (the
`OutboxOpKind` type). The `data` field is optional and is not sent for
`member.remove`.

## 4. Error Semantics

The error body follows RFC 9457 `application/problem+json`.

| Status | Constant | Case |
| ------ | --------- | ----- |
| 400 | `BATCH_ERR_MISSING_KEY` | `Idempotency-Key` header missing or empty |
| 422 | `BATCH_ERR_KEY_REUSE` | Key reused for a different payload (fingerprint does not match) |
| 409 | `BATCH_ERR_CONCURRENT` | Another request with the same key is still outstanding |

problem+json example per case:

400, missing header:

```json
{
  "type": "https://stemmagraph.example/problems/missing-idempotency-key",
  "title": "Idempotency-Key header missing",
  "status": 400,
  "detail": "Header Idempotency-Key is MANDATORY and must hold an RFC 9562 UUID."
}
```

422, key reused for a different payload:

```json
{
  "type": "https://stemmagraph.example/problems/idempotency-key-reuse",
  "title": "Idempotency-Key reused with different payload",
  "status": 422,
  "detail": "This key is already recorded for a different payload fingerprint."
}
```

409, request concurrent outstanding:

```json
{
  "type": "https://stemmagraph.example/problems/idempotency-key-concurrent",
  "title": "Request with this key is still in progress",
  "status": 409,
  "detail": "Wait for the previous request to finish before resending."
}
```

### Retry Rules

Only transport failures (network exception, request never reaching the
application) are retried by the client. All HTTP answers, including 4xx and 5xx,
are final and are not retried. Precedent: Workbox background sync, where
`fetchDidFail` is triggered only by a network exception, not by a response status.

## 5. Replay Semantics

A completed request that is resent with the same key and the same payload
fingerprint is answered again with the stored original response. Response shape:

```json
{ "applied": 3, "replay": true }
```

`applied` = number of ops applied in the original execution. `replay: true`
indicates an old answer for a key that has already completed (draft-08 IETF
semantics,
https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/).
A new execution returns `replay: false`.

## 6. Ordering and At-least-once

The client sends batches in order by `createdAt` (module `flush.ts`), only
moving on to the next batch after one batch is confirmed successful. On an
unstable network, resending makes the delivery semantics at-least-once.
Duplication from resends is prevented by the server via `Idempotency-Key`, so the
net effect on the server is equivalent to exactly-once.

## 7. Conflict Resolution

The server is the final conflict decider. Op application still uses the existing
LWW plus revision, following the `putTreeLww` pattern in `src/lib/offline/idb.ts`
(LWW based on `savedAt` + a one-generation backup slot). The client does not
resolve conflicts itself; the server answer is final for that batch.

## References

- IETF idempotency key header draft: https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/
  (last checked 30 Oct 2026, still -08, no -09 yet)
- RFC 9457 (problem details), RFC 9562 (UUID)
