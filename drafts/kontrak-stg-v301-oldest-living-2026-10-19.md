# CONTRACT v301-STG-OLDEST-LIVING PHASE I (PURE)

Project: Stemmagraph. Branch: improve/stg-v301-oldest-living (from origin/develop 1bd0558). Executor: fullstack (Raka). QA R1 by PM once the push is stable, or the 75-minute salvage threshold without a push. Self-merge is FORBIDDEN.

## Scope EXACTLY 2 NEW files

1. src/lib/stats/oldest-living.ts: pure module, NOL external imports, NOL imports from other src files.
2. src/lib/stats/oldest-living.test.ts: vitest, MINIMUM 12 explicit cases.

## MANDATORY API

```ts
export interface OldestLivingMember {
  id: string
  birthDate: string | null   // YYYY-MM-DD, strict living-stats parser pattern
  isAlive: boolean
}
export interface OldestLivingEntry {
  id: string
  ageYears: number
}
export function computeOldestLiving(
  members: OldestLivingMember[],
  topN?: number,   // default 10
  now?: Date,      // default new Date(), injected for determinism
): OldestLivingEntry[]
```

## AC

1. Candidate = isAlive true AND birthDate NOT null and parsed as a valid calendar date (strict YYYY-MM-DD parser, rejects 2026-02-30 and other formats, living-stats.ts pattern line 61 Ymd).
2. Age = full years, anniversary-aware: year(now) minus year(birth), minus 1 when the birthday has not yet passed this year (compare month, then day). A case exactly on the birthday counts as the new age.
3. Ordering: ageYears DESC, tie-break birthDate ASC (born earlier first), then id ASC lexicographic. Fully deterministic.
4. topN default 10; topN <= 0 returns an empty array; topN truncates the result.
5. No side effects, no direct Date.now() inside the function (now is injected or defaulted once at the top).

## MANDATORY test cases (min 12)

Empty; all deceased; birthDate null excluded; birthDate invalid excluded; age exactly on the birthday; birthday not yet reached (minus 1); leap 29 Feb birth; DESC ordering; equal age split by birth date; full tie split by id; topN default 10 with 12 candidates; topN 0 and negative return empty; topN 1.

## Prohibitions

Do not touch other files, family-graph, the existing living-stats, schema, storage, server, StatsSidebar, lockfile. UI wiring and i18n labels are PHASE II, separate. Privacy addendum for the wiring phase: the phase ii endpoint MUST be gated member-only (webtrees anchor Auth::isMember on the alive variant, evidence wake-52) and living data is subject to privacyStatus.

## Gates (mirror v300)

npm ci; npm run build rc 0 BEFORE vitest; tsc rc 0; eslint rc 0; dedicated vitest 12+ passing; regression of src/lib/genealogy 2106/2106 with NO failures; em dash 0 across the whole diff; pure core guard 0 hits. Granular commits, min 2 (module then test), and push origin branch.
