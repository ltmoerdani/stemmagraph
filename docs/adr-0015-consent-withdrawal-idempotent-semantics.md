# ADR 0015: Idempotent consent withdrawal semantics (v424 phase 2a AC4)

Date: 2026-11-06. Status: accepted. Implements GOAL v424 phase 2a
(consent withdrawal idempotent semantics).

## Context

The consent ledger (S-06a) is append-only with a pure reducer: a revoke against
a state without an active grant is an illegal transition that throws
`ConsentLedgerError` and the endpoint maps it to 409
`CONSENT_INVALID_TRANSITION`. This rule is correct for keeping the ledger
clean, but too harsh for the consent withdrawal API surface.

Two concrete problems:

1. A data subject who presses the withdrawal button twice (double click,
   network retry, request replay) receives 409 on the second call,
   even though the desired end result was already reached on the first
   call. This phantom failure damages the experience and triggers endless
   retries from the client.
2. GDPR Art. 7 paragraph 3: the data subject has the right to withdraw consent at
   any time, and withdrawal must be as easy as giving it. A grant against an empty
   ledger runs smoothly, while a revoke against a condition that was never granted
   (a new member imported without consent, or pre-ledger historical data)
   hits 409. The withdrawal path is harsher than the giving path.

International precedent: RFC 9110 section 9.2.2 notes that DELETE on
a resource that no longer exists is commonly answered success (204/200) or 404,
and idempotent semantics require the secondary effect of one request to be identical
for N identical requests. Following the idempotent HTTP tradition, a no-op DELETE
on a resource that is already gone is answered success.

## Decision

1. POST revoke (owner path `/api/v1/members/:memberId/consent` and the
   self path `/api/v1/members/:memberId/consent/self`) against a state without
   an active grant is a successful no-op: 200 with the full response shape
   `(record, granted, privacyStatus)`, without a new ledger row and without
   any privacyStatus change. Detection uses the pure helper
   `isIdempotentNoOpRevoke(action, state)` in
   `src/lib/consent/dispatch.ts`: true when the action is revoke and the state is not
   granted (never granted OR already revoked).
2. No-op response shape: `record` holds the last ledger record that
   forms the current state (stable across repeated calls, not a phantom record with a
   new timestamp), null when the ledger is empty; `granted` false;
   `privacyStatus` read as-is from the member without any write.
3. Error mapping is done in the adapter (server/index.ts), not in the
   reducer. The pure reducer `record.ts` still rejects a revoke without a grant
   as an illegal transition inside the transaction; the internal ledger
   rule does not change. Only the API response changes, when the request
   is certainly a no-op.
4. Order of checks in the endpoint: body validation (`parseConsentBody`, 400) and
   `createRecord` (400) run first, then ledger replay
   (`replayConsentState`) for the no-op check. As a result an invalid body still
   returns 400 even while the state is a no-op, and a corrupt ledger still returns 409
   (the S-06e guarantee is preserved). The normal path (grant, regrant, revoke against
   an active grant) is untouched and still returns 201 via the transaction.
5. The self path must not be harsher than the owner path: exactly the same no-op
   semantics, so that consent withdrawal by the data subject is as
   easy as by the administrator (GDPR Art. 7 paragraph 3).
6. No new endpoint, no wire format change for the normal path
   response. Old clients that do not know the new semantics stay compatible:
   409 only changes to 200 in the case that previously always failed.

## Consequences

- Client retries are safe: revoking again against the same state yields a
  semantically identical response, without ledger or privacyStatus
  side effects.
- The ledger never holds no-op rows; every row still represents a real
  transition, so historical replay and audit stay clean.
- Anti-enumeration is unaffected: the no-op check runs after the role
  guard and the self guard, which are already identical 404/403 for an absent member.
- Event emission is not triggered for a no-op (no ledger row, no
  phantom owner notification). Audit only for real decisions.
- Contract tests (AC2 + AC3) in `src/server/consent-revoke-idempotent-api.test.ts`
  use the same toStrictEqual + structuredClone + deepFreeze pattern as
  the previous consent API tests.

## References

- GDPR (Regulation (EU) 2016/679) Art. 7 paragraph 3: conditions for withdrawal
  of consent; withdrawal must be as easy as giving it.
- RFC 9110 (HTTP Semantics) section 9.2.2: idempotent methods, DELETE
  on a resource that is already gone is commonly answered success.
- Related ADRs: the S-06a/S-06b/S-06e ledger semantics (pure reducer, 409
  mapping, replay-inside-tx transaction) are not changed by this ADR.
