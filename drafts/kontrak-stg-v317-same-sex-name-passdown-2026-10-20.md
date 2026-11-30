# Contract v317-STG-SAME-SEX-NAME-PASSDOWN PHASE I (pure module + test)

Date: 2026-10-20. Author: PM Ardi (independent derivation from the Stemmagraph VISION, anchor verified first-hand wake-77).

## Anchor (verified first-hand by PM 20 Oct, NameRepository.php line 450, repo magicsunday/webtrees-statistics)

- sameSexNamePassdownByCentury(): LineChartPayload, two series father-son and mother-daughter on the axis of the child birth century.
- MIN_COHORT_SIZE = 10 (line 75): a cohort per century with fewer than 10 pairs is hidden per series (no data); the century stays on the axis when one of the series passes the floor.
- Name tokens: n_givn is split into tokens, case and diacritics folded (accented Jose equals plain Jose), one-letter initials dropped from the grouping key.
- Match: the intersection of parent and child tokens is not empty; the order and position of the tokens do not matter (anchor example: Johann Friedrich vs Wilhelm Friedrich match via Friedrich).
- Century: from the child birth year, lower bound; year 0 never exists; a negative BCE year is valid and folds to a negative century.
- VISION item: a Stemmagraph data differentiator (pure genealogical onomastic statistics, without commercial features).

## Anti-dup (verified by PM wake-77)

- grep passdown, namePassdown in src/ and server/: NONE.
- v317 and passdown: NONE in GOAL_HISTORY.md and drafts/.
- Substantively different from v311 given-name trends (name frequency per decade) and v313 surname-marriage matrix (chord matrix of marga-marriage pairs).
- Conclusion: CLEAN, may be prepared.

## Scope (2 NEW files only, plus this contract)

1. src/lib/stats/name-passdown.ts (pure module, no I/O, no commercial imports).
2. src/lib/stats/name-passdown.test.ts (vitest, 12 to 14 cases).

Touching other files is FORBIDDEN. Changing the lockfile is FORBIDDEN. Self-merge into develop is FORBIDDEN.

## Behaviour specification (PM design decisions, pure module precedent v312 to v316)

Export: computeSameSexNamePassdown(pairs: NamePassdownPair[]): NamePassdownResult

Types:

- NamePassdownPair { parentGivn: string; childGivn: string; childBirthYear: number | null; parentSex: string | null }
- NamePassdownResult { categories: number[]; fatherSon: (number | null)[]; motherDaughter: (number | null)[] }

Process:

1. Tokenize parentGivn and childGivn: split on spaces, trim. Normalize every token: lowercase, strip diacritics (NFD decomposition, then drop the combining marks). Drop empty tokens and tokens one character long (initials).
2. Pair validation: childBirthYear must be a number, NOT null, NOT NaN, NOT 0; parentSex 'M' or 'F' case-insensitive; both sides carry at least 1 valid token. If any check fails: the pair is dropped without an error.
3. Child century: century = Math.floor(year / 100) * 100 (a negative year yields a negative century).
4. Group per series (M to fatherSon, F to motherDaughter) and per century: total increments by 1; when the intersection of parent and child tokens is not empty, matches increments by 1.
5. categories = union of the centuries of both series, sorted ascending.
6. For each series and each century in categories: when total is below 10 the value is null; otherwise Math.round((matches / total) * 10000) / 10000 (fraction 0 to 1, 4 decimals).

MANDATORY edge cases to test:

- Empty array: categories [], fatherSon [], motherDaughter [].
- childBirthYear null or 0: the pair is dropped.
- parentSex 'U' or null: the pair is dropped.
- Diacritic fold: parent Jose vs an accented child Jose: match.
- A one-letter initial does not count as a token: parent "J. Friedrich" vs child "Friedrich" still matches via Friedrich, and "J." does not trigger a false match.
- Mid-position token match: Johann Friedrich vs Wilhelm Friedrich: match.
- Cohort of 9 pairs: null. Cohort of exactly 10: the fraction value.
- Two independent series: a century that only has fatherSon data still appears in categories, motherDaughter is null in that century.
- Negative BCE year -50: century -100.

Strict parser: an input that is not an array (null, undefined, object) MUST throw Error, QA correction pattern v308.

## Gates (mirror v312 to v316)

- npm ci (lockfile NOT changed afterwards, package.json NOT changed).
- npx vitest run src/lib/stats/name-passdown.test.ts: 12+ cases passing.
- npx tsc --noEmit rc 0.
- npx eslint on both files rc 0.
- npx vite build rc 0.
- grep em dash in both files: 0 hits.
- Regression of src/lib/stats/: NO new FAIL.
- The em dash character is forbidden in all text, including commit messages.

Self-merge into develop is FORBIDDEN. Final report: branch name, commit SHA, gates output.
