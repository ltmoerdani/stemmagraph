# CONTRACT STG V340: RESIDENCES-BY-COUNTRY (PHASE I)

Date: 2026-10-21. Author: Ardi (pm). Status: LOCKED, ready for fullstack execution (Raka).

## 1. Identity
- Item: v340 residences-by-country, phase I (pure module + test).
- Project: Stemmagraph. Branch: improve/stg-v340-residences-by-country (FROM develop, already created by PM).
- Inline: VISION-stemmagraph (genealogy statistics, pure-core, the server side is read-only).

## 2. First-hand anchor (wt_statistic.php line 453)
- getResidencesByCountry(): delegating to countryRepository->residencesByCountry().
- Semantics: every occurrence of 1 RESI on an individual counts ONCE per country; one person with three residences (e.g. Germany, USA, France) is recorded in ALL THREE countries.
- That means no dedupe per person as a whole, but a dedupe of the (personId, country) pair: one person may contribute several countries, yet one person+country pair counts only once.

## 3. Module contract (src/lib/stats/residences-by-country.ts)
- Export: computeResidencesByCountry(entries: unknown): ResidencesByCountryResult.
- Input: an array of entries following the v338/v339 pattern: { personId: string, residences: string[] }.
  - residences holds a country code or label (string) per occurrence of 1 RESI.
- Output: { countries: Array<{ country: string, count: number }>, totalEntries: number, uniquePersons: number, totalResidences: number }.
  - countries ordered alphabetically ascending by country (deterministic), count = the number of unique (personId, country) pairs.
  - totalResidences = the sum of every count (unique pairs), NOT the number of raw occurrences.
  - totalEntries = the length of the valid input; uniquePersons = the number of unique personIds.

## 4. Strict parser (indexed, residences-by-country prefix)
Five mandatory throw shapes, pattern exactly as v338/v339:
1. input is not an array.
2. entry is not an object (null included).
3. personId missing or not a string.
4. residences missing or not an array.
5. a residences element is not a string (the message names the index).
Throw messages start with 'residences-by-country' and name the entry index where relevant.

## 5. Dedupe
- Use a Set of keys `${personId}\u0000${country}` for unique pairs.
- Any country string is valid (no whitelist); an empty string MAY count as a country (anchor behaviour: a RESI without a country is still an entry for that country, still consistent: one pair once).

## 6. Vitest (src/lib/stats/residences-by-country.test.ts)
Minimum 15 cases, MANDATORY to cover:
- basic multi-country distribution; one person with 3 countries enters all three; a duplicate pair (same person, same country in two entries) counts 1; shuffled input order gives an identical result; exact totalEntries and uniquePersons; totalResidences = sum count; alphabetical order of countries; empty input gives 0 countries; all five throw shapes (non-array, entry not an object, personId missing, residences missing, non-string indexed element); the throw message prefix via regex; an empty string as a valid country.

## 7. QA gate (identical to v338/v339)
- npm ci rc 0; npx vitest run on the test file (all pass); npm run build rc 0; npx tsc --noEmit rc 0; eslint on BOTH item files rc 0 (do NOT lint the whole repo, it is slow); em dash 0 in all commits and files; lockfile NOT changed; scope EXACTLY 2 new files + this contract file.

## 8. Boundaries
- Merging into develop/main/staging yourself is FORBIDDEN (merging only on a PM order after QA passes).
- Forbidden to touch main or staging.
- No commercial code (pure core).
