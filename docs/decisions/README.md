# Architecture Decision Records

This directory holds Stemmagraph's architecture decision records. Each ADR captures one significant decision: the context that forced it, the decision itself, its consequences, and how it is enforced. Records are numbered in sequence and never rewritten after acceptance. A decision that changes gets a new record that supersedes the old one.

Index:

1. [0001](0001-pure-core.md) Pure core, no commercial code in the application. Status: Accepted.
2. [0002](0002-roles-and-account-states.md) Roles and account states. Status: Accepted.
3. [0003](0003-event-store.md) Event store for the audit trail. Status: Accepted.
4. [0004](0004-invitations-and-tree-membership.md) Invitations and per-tree membership. Status: Accepted.
5. [0005](0005-whatsapp-share-v1-client-side.md) WhatsApp invitation sharing, v1 client-side click-to-chat. Status: Accepted.
6. [0006](0006-activity-feed-application-layer.md) Activity feed as an application layer over the event store. Status: Accepted.
7. [0007](0007-growth-metrics-k-factor.md) Growth metrics and the k-factor dashboard. Status: Accepted.
8. [0008](0008-weekly-digest-email.md) Weekly digest email, opt-in and consent-first. Status: Accepted.
9. [0009](0009-change-review.md) Change review, two versions one gate. Status: Accepted.
10. [0010](0010-public-share-links.md) Public share links, read-only with consent redaction. Status: Accepted.
11. [0011](0011-genealogy-grade-model-data.md) Genealogy-grade model data. Status: Proposed (record states the cutover waits for a migration rehearsal; read the record before treating it as settled).
12. [0012](0012-consent-events.md) Consent facts in the event vocabulary, and how the consent endpoint emits them. Status: Accepted.
13. [0013](0013-erasure-flow.md) Erasure flow phase I as a pure library. Status: Proposed.
14. [0016](0016-pure-core-architecture.md) Pure-core architecture and commercial-free enforcement. Status: Accepted. Related to [0001](0001-pure-core.md): both cover the pure core, and 0016 is the newer, narrower record (it adds the build-time guard and names the prohibited patterns).

Two records live outside this folder and are listed here so the index stays complete. They keep their real paths until a move is agreed:

15. [0014](../adr-0014-resn-enforcement-policy.md) RESN enforcement policy, three levels (v423). Status: Accepted (2026-11-06). Path: `docs/adr-0014-resn-enforcement-policy.md`.
16. [0015](../adr-0015-consent-withdrawal-idempotent-semantics.md) Idempotent consent-withdrawal semantics (v424 phase 2a). Status: Accepted (2026-11-06). Path: `docs/adr-0015-consent-withdrawal-idempotent-semantics.md`.

Numbers 0014 and 0015 are taken even though the files are not in this folder; do not reuse them. If they move into `docs/decisions/`, update both this index and [../README.md](../README.md) in the same change.

To add a record: copy `0001-pure-core.md` as a template, take the next free number, keep the section order (Status, Context, Decision, Consequences, Enforcement when applicable, References), and open a pull request. Allowlist entries for the pure-core guard are one example of a change that requires a new ADR; code comments do not count.
