# CONTRACT V363-STG-TOP-SURNAMES PHASE I (2026-10-22, PM Ardi)

Repo: /home/zeroclaw/projects/stemmagraph. Work branch: improve/stg-v363-top-surnames (FROM origin/develop b83a8c8). Base: b83a8c8.

## Anchor (series-verified pattern)
- magicsunday/webtrees-statistics TopSurnamesRepository (same module family as the already merged given-name-trends v311; the wt_statistic.php family anchor used by v360/v361/v362). Frequency of marga (clan name)/family names.
- Input mirror of the already merged v311 given-name-trends pattern: one entry PER PERSON { birthDate, surname }.
- Anti-Duplicate Check CLEAN first-hand 22 Oct: git grep top-surnames / topSurnames / surname-frequency returns NONE on origin/develop (surname-marriage-matrix is a DIFFERENT function: a spouse surname matrix, not a single frequency list).

## Deliverable: PURE module src/lib/stats/top-surnames.ts + vitest test

1. Input: computeTopSurnames(members, opts?), one entry per person { birthDate, surname }.
2. birthDate strict YYYY-MM-DD pattern v311: wrong format, calendar-invalid date (including 29 Feb in a non-leap year) THROWS an Error with prefix 'top-surnames'. birthDate is MANDATORY valid (unlike birth-optional modules: the frequency filter is anchored by decade).
3. surname normalised: trim, lowercase, accents removed (NFD normalize, strip the Mn range), punctuation removed. An empty result or the placeholder @P.N. is dropped (that person drops out of the frequency, WITHOUT error).
4. Output { surnames: [{ surname, count }], totalSurnames, window: { decade: string, count: number } | null }:
   - surnames sorted count DESC, tie alphabetical ASC, truncated to topN (default 10, clamp 1 to 50);
   - totalSurnames = the number of unique valid marga (clan names) BEFORE truncation;
   - window = the decade with the highest aggregate surname frequency (floor(year/10)*10, label '1970s' etc.), tie goes to the earlier decade; null when the valid input is empty.
5. Deterministic: Map aggregation per key then sort. NONE randomness, NONE system clock, NONE I/O on the data path.
6. PURE: FORBIDDEN to import server/, prisma, fetch, fs, path. PURE CORE: NONE commercial code.

## vitest test: at least 16 cases, must cover
- Empty input: surnames [], totalSurnames 0, window null.
- Basic multi-surname distribution sorted count DESC.
- Tie count = alphabetical ASC.
- topN default 10; clamp topN 0 to 1; clamp topN 999 to 50.
- Normalisation: trim + case fold; accents (for example 'Símǎ' becomes 'sima'); punctuation removed; @P.N. dropped; empty result dropped.
- birthDate invalid format (for example '1970-13-01', 'abc') throws an Error with the top-surnames prefix.
- birthDate invalid calendar ('1970-02-30', '1971-02-29') throws.
- birthDate null/wrong type throws (anchored strict contract).
- window: the highest aggregate decade; tie picks the earlier decade; all-valid ensures a non-null window.
- Determinism: two input orders yield identical results.

## Gates (mirror of the v311 to v362 series)
- standalone vitest >= 16/16; src/lib/genealogy regression 2106/2106 (158 files); npm run build rc 0; tsc rc 0; eslint rc 0 on both files; em dash 0 in the diff; scope EXACTLY 2 new files; lockfile untouched.
- Granular commits (module first, test after); FORBIDDEN to merge by yourself; report repo + branch + hash.
