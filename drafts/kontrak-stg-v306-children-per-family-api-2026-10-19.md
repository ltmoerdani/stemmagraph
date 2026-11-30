# CONTRACT v306-STG-CHILDREN-PER-FAMILY-API (phase ii, LOCKED by PM wake-60, 19 Oct 2026)

Source: phase ii of the v297 children-per-family pure module (merged 435557f). PM derivation from the phase ii candidate queue in BOARD wake-59 (children-per-family is on the list of pure modules without a route). Em dash 0.

## Scope EXACTLY 2 files

1. `server/index.ts`: ADD-ONLY ONE route `GET /api/v1/trees/:treeId/stats/children-per-family` after the last stats route. Changing existing code is FORBIDDEN, including `buildFamilyUnits` and `requireAuthStatsLiving`.
2. NEW test file `src/lib/stats/children-per-family-api.test.ts`, min 10 cases, pattern `living-stats-api.test.ts`: full prisma mock via `vi.hoisted`, a real express server on an ephemeral port, native fetch, no new dependency.

## Route contract

- Guard: `requireAuthStatsLiving` (401 carrying a Bearer challenge) + `guardTreeAction(req.userId, treeId, 'view_tree')` (403 non-member without WWW-Authenticate, 404 no tree).
- Data: `prisma.familyRelationship.findMany` with a minimal select `{ memberId, relatedId, type }` following family-size; families are formed by the existing helper `buildFamilyUnits(rels)` WITHOUT changes; the result feeds `computeChildrenPerFamilyDistribution` from `src/lib/stats/children-per-family.ts` (phase i module, change FORBIDDEN).
- 200 output: full distribution payload `{ distribution: [{ children, familyCount }], familyCount, average }` WITHOUT PII fields (no member id, name, date). Empty tree: `{ distribution: [], familyCount: 0, average: 0 }` from the module.
- No query param: tree-wide endpoint, no topN. Values are NOT 400 INVALID_* cases, NONE for this endpoint.
- Cache: `Cache-Control: private, no-cache` + strong sha256 ETag over the body + a matching `If-None-Match` answered with an explicit 304 that re-emits both headers (pattern exactly as family-size line 2085 and v288).
- Error: catch 500 `{ code: 'CHILDREN_PER_FAMILY_ERROR', message }`.
- Add-only route comments written in Indonesian, 0 em dash.

## MANDATORY test cases (min 10)

401 without auth; 403 non-member; 404 no tree; 200 full payload on a tree holding several families (exact aggregate values: children buckets asc, familyCount per bucket, average 1 decimal); tree without child relations (family key B spouse childIds empty, average 0); empty tree; a duplicate child from a double relation is still deduped (bucket values do not inflate); the ETag + If-None-Match headers produce a 304 carrying Cache-Control; 500 when prisma rejects (code CHILDREN_PER_FAMILY_ERROR); no PII field in the body (key-shape assertion on the payload).

## Prohibitions

Do not touch the children-per-family.ts pure module, buildFamilyUnits, existing stats modules, StatsSidebar, schema, storage adapter, lockfile. Self-merge is FORBIDDEN.

## Gates

`npm ci`; `npm run build` rc 0 BEFORE vitest; dedicated 10+; regression `src/lib/genealogy` + `src/lib/stats` with NO substantive failures (baseline 2292 passed, 5 stats test files flaky under parallel load, confirmed with a serial rerun, precedent pattern); tsc rc 0; eslint delta rc 0; em dash 0 in the diff; scope EXACTLY 2 files.
