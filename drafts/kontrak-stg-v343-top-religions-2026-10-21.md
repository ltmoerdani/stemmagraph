# CONTRACT V343-STG-TOP-RELIGIONS-TOPN PHASE I (2026-10-21)

Project: Stemmagraph. Branch: improve/stg-v343-top-religions from origin/develop 291ea5b. PM Ardi wake-110.

## 1. Anchor

wt_statistic.php line 1186: getTopReligions(int $limit) delegating to religionRepository->top($limit). Anchor doc comment: top-N religions / confessions from 1 RELI fact per individual, case-folded so spelling variants merge into one bucket. Verified first-hand by PM wake-110.

## 2. Anti-dup

git grep religion: NONE on origin/develop src server (first-hand 21 Oct). The top-occupations module (v333) differs in substance (occupations). BOARD and GOAL_HISTORY: NO v343 or religions. Context note: v342 mortality-anomalies was CANCELLED at wake-110 because v314 is already merged (lesson: check git log --all path before writing a contract).

## 3. Interface (module src/lib/stats/top-religions.ts)

export interface TopReligionsResult { items: Array<{ label: string; count: number }>; totalDated: number; distinctCount: number; limit: number }
export function computeTopReligions(entries: unknown, options?: { limit?: number }): TopReligionsResult

## 4. Semantics and strict parser

- entries must be an array; each entry is an object { religion: string }; a violation throws Error with a message starting 'top-religions' naming the entry index.
- options.limit integer >= 1, default 8 (mirroring the anchor topN default 8); invalid throws with the same prefix.
- Case-folded normalization: trim + toLowerCase (consistent with v332 v333). An empty string after trim: counted as a single separate 'unknown' series, kept out of the ranking.
- items: ordered by count desc, tie alphabetical asc, sliced to limit, lowercase label.
- totalDated: the number of entries with a non-empty string. distinctCount: the number of unique non-empty buckets.
- Deterministic: NO randomness, NO system clock.

## 5. Vitest (src/lib/stats/top-religions.test.ts)

Minimum 15 cases, MANDATORY to cover: basic aggregation; case-folded merge of spelling variants; count desc order; tie alphabetical asc; limit truncates; custom limit; an invalid limit throws; empty input; an empty string lands in a separate unknown series and stays out of the ranking; five throw shapes (entries not an array, entry not an object, religion not a string, with the index in the message); the message prefix via the regex /top-religions/; exact distinctCount; exact totalDated.

## 6. QA gate (identical to v341)

npm ci rc 0; npx vitest run on the test file, all pass; npm run build rc 0; npx tsc --noEmit rc 0; eslint on BOTH item files rc 0 (do NOT lint the whole repo); em dash 0; lockfile NOT changed; scope EXACTLY 2 new files plus the contract.

## 7. Boundaries

Merging into develop/main/staging yourself is FORBIDDEN. Forbidden to touch main or staging. Pure core without commercial code.
