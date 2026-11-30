# CONTRACT v311-STG-GIVEN-NAME-TRENDS PHASE I (19 Oct 2026, PM Ardi, BUFFER)

> Stemmagraph demography series, anchor magicsunday/webtrees-statistics GivenNameTrendsRepository::countByDecade (improver access 19 Oct raw.githubusercontent). Given-name trends per birth decade. PM ANTI-DUP CLEAN 19 Oct: NONE given-name-trends variant in src and server, v311 NONE in GOAL_HISTORY.

## SCOPE: EXACTLY 2 NEW files, add-only

1. src/lib/stats/given-name-trends.ts, pure module without I/O:
   - export interface NameTrendMember { birthDate: string, givenName: string }
   - export interface NameDecadeCell { name: string, decade: string, count: number }
   - export interface NameTrendsResult { names: string[], decades: string[], series: Array<{ name: string, countsByDecade: Record<string, number> }>, totalNames: number }
   - export function computeGivenNameTrends(members: NameTrendMember[], opts?: { topN?: number }): NameTrendsResult, default topN 10, range 1 to 50
   - Given-name token extraction: split on spaces, first token; case-fold normalization (lowercase) plus punctuation removed (periods, commas, etc.); @P.N. tokens and empty placeholders dropped; dedup of tokens per person (a person carrying the same name twice counts once).
   - Decade from birthDate parsed strictly as YYYY-MM-DD (v301 parser pattern, invalid date thrown): keys 1970s etc. = floor(year/10)*10.
   - Count per name plus decade pair; names ordered by total count DESC, tie alphabetically ASC, take topN; decades ordered chronologically ASC; the series holds only the selected names with countsByDecade complete for all decades (explicit zero as 0).
   - Fully deterministic, input order does not affect the result.
2. src/lib/stats/given-name-trends.test.ts vitest, min 12 explicit cases:
   empty input; one name in one decade; case fold MERI meri Meri counts as one; punctuation cleaned; P.N. placeholder guard dropped; token dedup per person; two decades separated and ordered; topN truncates; topN 0 and negative and above 50 handled (clamp or error, one consistent rule); countsByDecade zero explicit; invalid date rejected; determinism across two calls; alphabetical tie.

## PROHIBITIONS
Without touching: existing stats modules, family-graph, schema, server, UI adapter, StatsSidebar, i18n, lockfile. Phase ii route wiring plus phase iii UI follow once phase i is merged. Self-merge into develop is FORBIDDEN. Committing to main or staging is FORBIDDEN. 0 em dash in the diff.

## GATES (mirror v301 v304)
npm ci; npm run build rc 0 BEFORE vitest; dedicated 12/12 green; regression npx vitest run src/lib/genealogy green, baseline 2106 (serial rerun when load-flaky); npx tsc --noEmit rc 0; npx eslint on the 2 delta files rc 0; scope EXACTLY 2 new files plus the contract. Early commit at minute 5 to 10, push after each commit.

## EXECUTION
Branch improve/stg-v311-given-name-trends from origin/develop (prepared by PM after the final lock). SERIAL DISPATCH after the verdict of the queue item ahead of it, to avoid a working-tree clash with the same executor.
