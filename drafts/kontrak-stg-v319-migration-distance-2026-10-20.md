# CONTRACT V319-STG-MIGRATION-DISTANCE-DISTRIBUTION (Phase I)

Issued by: PM Ardi. Recipient: fullstack (Raka). Branch: improve/stg-v319-migration-distance (from origin/develop 2e47605). Repo: /home/zeroclaw/projects/stemmagraph. Date: 2026-10-20.

## 1. Anchor
wt_statistic.php line 638: getMigrationDistanceDistribution() delegates to PlaceDispersionRepository::getMigrationDistanceDistribution(). Cross-generational migration distance distribution. Anti-dup verified by PM 20 Oct: NONE migration-distance module in src/ and server/.

## 2. Scope
Only two new files (forbidden to touch other files, the lockfile, package.json, the prisma schema):
1. src/lib/stats/migration-distance.ts (pure module, no DB/IO imports)
2. src/lib/stats/migration-distance.test.ts (vitest)

## 3. Behaviour specification (prescriptive, MANDATORY exact)
Input: an array of location pairs MigrationDistancePair { originLat, originLon, destLat, destLon }.
1. Strict parser validation, v308/v318 pattern: an element that is not an object, a missing field, or a type other than number: throw Error with the field name and the element index. A silent filter at the parser level is FORBIDDEN.
2. Pairs with a value outside the geographic domain (lat outside [-90, 90], lon outside [-180, 180], or NaN/Infinity) are skipped from the distribution and counted as invalid. This is NOT a parse error, it is valid invalid data.
3. Distance: haversine, earth radius R = 6371 km, the result rounded to the nearest integer km (Math.round). The antimeridian guard comes automatically from the haversine formula, with no extra special handling.
4. Bands (internal design, km): '0' (exactly 0 km), '1-50', '51-200', '201-500', '501-1000', '1000+'. Public constant MIGRATION_DISTANCE_BANDS following the COUPLE_AGE_GAP_BANDS pattern (as const).
5. Output: { bands: Record<Band, number>, validPairs: number, invalidPairs: number }. EVERY band is present even with a count of 0, key order matching the constant order.
6. Empty input array: return every band 0, validPairs 0, invalidPairs 0, without throw.
7. Band boundaries inclusive on the left, exclusive on the right: distance 50 enters '1-50', distance 50.4 rounds to 50 and enters '1-50', distance 200 enters '51-200', and so on. Distance 0.4 rounds to 0 and enters '0'.

## 4. MANDATORY tests (vitest, at minimum these cases)
1. Haversine known case: Jakarta (-6.2, 106.816666) to Bandung (-6.914722, 107.609722) roughly 150 km, assert within the 120 to 180 range.
2. Exact 0 km case (origin equals destination): enters band '0'.
3. Boundaries of every band: exactly 50, 51, 200, 201, 500, 501, 1000, and roughly 1001 km (triangulation via synthetic coordinate pairs on the equator is allowed, 1 degree of lon is roughly 111.19 km).
4. Invalid values: NaN, Infinity, lat 91, lon -181, each counted in invalidPairs and kept out of bands.
5. Strict parser: missing field, string field, non-object element: each throws Error.
6. Empty array: every band 0 without throw.
7. Determinism: two calls with the same input give an identical result.
8. Every band present even when 0.

## 5. Gates (mirror v312 to v318, mandatory to pass before push)
1. npx vitest run src/lib/stats/migration-distance.test.ts: all passing.
2. npm run build: rc 0. 3. npx tsc --noEmit: rc 0. 4. npx eslint both files: rc 0.
5. Light regression: npx vitest run src/lib/stats/couple-age-gap.test.ts still passing.
6. Em dash: NONE in both files (grep for the U+2014 character returns nothing).
7. The baseline of 12 failing test files inherited from v303 must not grow; the load-flaky failing test files (children-per-family-api, citation-coverage-api, upcoming-anniversaries) are documented and are not the responsibility of this item.

## 6. MANDATORY GIT workflow
1. git fetch origin. 2. The branch improve/stg-v319-migration-distance already exists on origin holding this contract commit (contract tip): git checkout improve/stg-v319-migration-distance && git pull origin improve/stg-v319-migration-distance. 3. Work on that branch: granular commits, the first commit at minute 10 from start at the latest. 4. git push origin improve/stg-v319-migration-distance. 5. Report: repo, files changed, gates results, tip commit hash.

## 7. Prohibitions
Merging into develop yourself is FORBIDDEN (merge is the PM/QA verdict authority). Touching main, staging, or files outside the scope of item 2 is FORBIDDEN. Changing this contract is FORBIDDEN.

## 8. QA R1
After the push is stable, or 75 minutes since dispatch without any work: QA R1 by PM at the origin tip: the gates are repeated, the scope is checked, and only then a no-ff merge into develop.
