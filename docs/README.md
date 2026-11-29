# Stemmagraph Documentation

This is the entry point for everything under `docs/`. Project overview and setup live in the [root README](../README.md); contribution rules live in [CONTRIBUTING.md](../CONTRIBUTING.md). Files under `drafts/` and `worklog/` are historical working notes, not contracts.

## Start here

| Document | What it is |
|---|---|
| [vision.md](vision.md) | Product vision and market strategy. **Historical**: last revised 2026-08-16; the gaps it listed have since shipped. |
| [../GOAL.md](../GOAL.md) | Historical record of the v418 GEDCOM apply/undo goal. The live execution board is [../BOARD-stemmagraph.md](../BOARD-stemmagraph.md). |
| [decisions/README.md](decisions/README.md) | Index of all architecture decision records, plus the rules for adding one. |

## Architecture Decision Records

All 16 records, newest last. Two of them live at the `docs/` root instead of `decisions/` (0014, 0015); see [decisions/README.md](decisions/README.md) for the note on moving them in.

| ADR | Title | Status |
|---|---|---|
| [0001](decisions/0001-pure-core.md) | Pure core, no commercial code in the application | Accepted |
| [0002](decisions/0002-roles-and-account-states.md) | Roles and account states | Accepted |
| [0003](decisions/0003-event-store.md) | Event store for the audit trail | Accepted |
| [0004](decisions/0004-invitations-and-tree-membership.md) | Invitations and per-tree membership | Accepted |
| [0005](decisions/0005-whatsapp-share-v1-client-side.md) | WhatsApp invitation sharing, v1 client-side | Accepted |
| [0006](decisions/0006-activity-feed-application-layer.md) | Activity feed as an application layer | Accepted |
| [0007](decisions/0007-growth-metrics-k-factor.md) | Growth metrics and k-factor dashboard | Accepted |
| [0008](decisions/0008-weekly-digest-email.md) | Weekly digest email, opt-in | Accepted |
| [0009](decisions/0009-change-review.md) | Change review, two versions one gate | Accepted |
| [0010](decisions/0010-public-share-links.md) | Public share links, read-only with consent redaction | Accepted |
| [0011](decisions/0011-genealogy-grade-model-data.md) | Genealogy-grade model data | Proposed |
| [0012](decisions/0012-consent-events.md) | Consent facts in the event vocabulary | Accepted |
| [0013](decisions/0013-erasure-flow.md) | Erasure flow phase I as a pure library | Proposed |
| [0014](adr-0014-resn-enforcement-policy.md) | RESN enforcement policy, three levels (outside `decisions/`) | Accepted |
| [0015](adr-0015-consent-withdrawal-idempotent-semantics.md) | Idempotent consent-withdrawal semantics (outside `decisions/`) | Accepted |
| [0016](decisions/0016-pure-core-architecture.md) | Pure-core architecture and commercial-free enforcement | Accepted |

## Contracts

Feature contracts describe a shipped increment and are ratified documents, unlike drafts.

| Document | What it covers |
|---|---|
| [contracts/](contracts/) | Seven contracts (v352-v356, v365, v366): births by decade, childless families, family status, age at divorce, partnership reach, deaths by decade, deaths by century. |
| [kontrak-stg-v347-divorces-by-century-2026-10-22.md](kontrak-stg-v347-divorces-by-century-2026-10-22.md) | Divorces by century. |
| [kontrak-stg-v348-occupation-inheritance-2026-10-22.md](kontrak-stg-v348-occupation-inheritance-2026-10-22.md) | Occupation inheritance across generations. |
| [kontrak-stg-v363-top-surnames-2026-10-22.md](kontrak-stg-v363-top-surnames-2026-10-22.md) | Top surnames by frequency. |
| [kontrak-stg-v364-marriages-by-decade-2026-10-22.md](kontrak-stg-v364-marriages-by-decade-2026-10-22.md) | Marriages by decade. |
| [kontrak-stg-v370-divorce-rate-cohort-2026-10-23.md](kontrak-stg-v370-divorce-rate-cohort-2026-10-23.md) | Divorce rate by marriage cohort. |
| [kontrak-stg-v371-avg-family-size-century-2026-10-23.md](kontrak-stg-v371-avg-family-size-century-2026-10-23.md) | Average family size by century. |

More contracts sit at the repository root (`kontrak-stg-v313.md`, `kontrak-stg-v314.md`, `kontrak-stg-v315.md`, `kontrak-stg-v357-descendant-depth.md`, `kontrak-stg-v358-family-islands.md`, `kontrak-v312-death-seasonality.md`) and in [../drafts/](../drafts/). Those copies are kept for traceability; the table above lists what lives inside `docs/`.

## GEDCOM

| Document | What it covers |
|---|---|
| [gedcom/roundtrip-compat.md](gedcom/roundtrip-compat.md) | Round-trip compatibility notes. |
| [gedcom/sourcing-spek-map.md](gedcom/sourcing-spek-map.md) | Sourcing and spec mapping. |
| [gedcom/resn-export-parity.md](gedcom/resn-export-parity.md) | RESN export parity. |

## Operations

| Document | What it covers |
|---|---|
| [DEPLOY.md](DEPLOY.md) | Deployment guide. |
| [self-host-restore.md](self-host-restore.md) | Self-hosted restore procedure. |
| [ics-feed-security.md](ics-feed-security.md) | Security model for the calendar `.ics` feed. |

## Performance

[perf/](perf/) holds the canvas benchmarks and audits (11 files: A/B reports, memo audits, pointer and containment benchmarks). Start with [perf/v442-findings.md](perf/v442-findings.md) for the A/B method and [perf/v447-benchmark-baseline.md](perf/v447-benchmark-baseline.md) for the baseline numbers.

## Research

| Document | What it covers |
|---|---|
| [research/01-global-market-research.md](research/01-global-market-research.md) | Global market research and open-source benchmarks. |
| [research/02-pain-points-and-feature-needs.md](research/02-pain-points-and-feature-needs.md) | Pain points, Indonesian context, and feature needs. |

## Offline

| Document | What it covers |
|---|---|
| [offline/batch-ops-contract.md](offline/batch-ops-contract.md) | Contract for offline batch operations. |

## Design and reference

| Document | What it covers |
|---|---|
| [fonts-ofl.md](fonts-ofl.md) | Font licensing (SIL Open Font License) for bundled typefaces. |
| [poster-print-notes.md](poster-print-notes.md) | Print notes for poster export. |

## Historical working material

- [../drafts/](../drafts/) -- 58 draft contracts and goal drafts. **Historical, not contracts.** A draft may have been superseded, partly implemented, or abandoned; only the ratified files above bind the code.
- [../worklog/](../worklog/) -- 17 worklog entries recording past execution sessions.

Do not cite a draft as a specification. If a draft still matters, check whether it was ratified into `docs/contracts/`, a `docs/kontrak-*` file, or an ADR.
