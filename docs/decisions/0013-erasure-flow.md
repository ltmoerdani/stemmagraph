# ADR 0013: Erasure flow Phase I as a pure library

## Status

Proposed (2026-09-17). Part S-09b-i on the `improve/stg-s09b-i-erasure` branch.

## Context

Vision 0.8 places privacy as a product pillar: the family holds full control over the data of living people inside the graph. Two regulations assert that obligation. Law PDP 27/2022 gives the data subject a right to erasure, GDPR Art. 17 names it the right to erasure, and both demand fulfilment within 30 days of the request being received.

Today the consent ledger (S-06a, src/lib/consent) records the granting and withdrawal of consent, and ADR 0012 puts every consent decision into the event store as an audit fact. What is still missing is a mechanism for a deeper request: removing the identity trace of a living person from the graph while keeping the graph useful for the rest of the family.

The S-09a lesson showed that the main risk of the previous task sat in the wiring layer: integration tests that need app.listen block and slow the feedback loop. This erasure phase is deliberately separated so the core logic can be verified quickly without touching the server.

## Decision

Phase I produces a pure library in src/lib/consent/erasure.ts, with no external imports and no IO, the same pattern as the other consent modules:

- `ErasureRequest` state machine: REQUESTED then COMPLETED or CANCELLED. The last two states are final; a transition violation throws `ErasureError`, kept separate from the plain Error following the `ConsentLedgerError` pattern so the Phase II endpoint can map different response codes.
- `createErasureRequest` computes `dueAt` exactly 30 days after `requestedAt`. `assertErasureDeadline` rejects a dueAt that exceeds the deadline, so a delay beyond the regulatory promise can never be stored.
- `isErasureDue` flags requests that pass the deadline; exactly at dueAt still counts as within the deadline.
- `computeErasurePlan` assembles the redaction plan for a living person: name and life dates are redacted, the photo is removed, relationships are kept as an anonymous graph. The `ErasureMemberFacts` argument lets the caller declare fields that do not exist; the empty default assumes all fields exist (conservative).

Phase II (endpoint wiring, a separate task) will map the state machine to endpoints, execute the plan against storage, and connect to the event store. Phase II must honour two prohibitions: zero schema.prisma changes until the storage decision is clear, and integration tests without app.listen.

Consistent with ADR 0012: a completed erasure request will later deserve its own audit fact in the event store, but its vocabulary is not opened in this phase so the contract matures first in the pure layer.

## Consequences

Erasure decision logic can now be tested quickly (22 vitest cases, milliseconds per run) and reused by endpoints, CLI, or background jobs without duplicating rules. The price paid: Phase II still has to be built before there is real product value, and the plan produced by `computeErasurePlan` is only a contract, not yet an execution. Because the 30 day deadline and the list of actions are locked in one module, a regulatory change only touches one file.
