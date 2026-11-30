# ADR 0014: Three-level RESN enforcement policy (v423 AC2d)

Date: 2026-11-06. Status: accepted. Implements GOAL v423 AC2.

## Context

GEDCOM 7 defines RESN as a List of Enum with three values:
CONFIDENTIAL, PRIVACY, LOCKED. The verbatim field is stored as-is in the
`FamilyMember.resnVerbatim` column (migration 20261106030000, additive nullable)
so a round-trip export does not lose the original form (Pillar 1 portability).

## Decision

1. CONFIDENTIAL: read axis. The member does not appear on the normal read path
   (list and GET by id answer 404 with a shape identical to an absent member, anti-enumeration).
   Implementation: `isResnHidden` in `src/lib/privacy/resn-enforcement.ts`.
2. LOCKED: mutation axis. Edit (PUT) and delete (DELETE) are rejected with 403
   `MEMBER_LOCKED` before the role guard, consistent with the existing server error pattern.
   Implementation: `isResnLocked`.
3. PRIVACY: no new logic. Still goes through the existing export gate
   (`exportPrivacyGate`, `public-tree`, `member-redaction`).
4. Fail-closed: empty or whitespace verbatim = intact baseline (not an
   unknown value), so legacy data behaviour does not change. Multi-value
   combinations are resolved as the most restrictive OR merge through the AC1 composite
   resolver (`resolveResnComposite`). Tokens unknown to the enum set
   are treated as most restrictive: hidden and locked at once; malformed
   data never widens access.
5. LOCKED covers the hidden axis (hidden true), per the AC1 composite
   semantics: LOCKED OR PRIVACY = LOCKED.

## Consequences

- Legacy data without RESN is not affected at all (nullable column,
  null = intact baseline).
- GEDCOM export still produces a valid parseable file; enforcement only
  touches the API read and mutation paths, and does not touch export
  serialisation.
- An editor MUST remove or change RESN through the administration
  path (a LOCKED record cannot be edited through the normal API), per GEDCOM 7
  restriction semantics as an editorial control.
