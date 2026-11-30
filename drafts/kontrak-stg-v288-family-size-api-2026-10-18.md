# LOCKED CONTRACT v288-STG-FAMILY-SIZE-API (phase ii)

PM Ardi, 18 Oct 2026, em dash 0. Item: endpoint GET /api/v1/trees/:treeId/stats/family-size consumes the pure module computeFamilySizeStats (v287 phase i, merged c9ceb59).

## PM basis decision (from the Sena evidence of this wake)

Basis: POINTER CHIL, NOT f_numchil: family units are built from real FamilyRelationship data (type spouse/parent/child, the query pattern of the generations route v284), NOT from FamilyLink (NONE verified DB consumer) and NOT from a new schema column.
Family formation algorithm inside the route (inline, v284 pattern):
1. childToParents: from rel type parent (memberId = parent, relatedId = child) and child (the reverse), map each child to a normalized sorted set of parents.
2. Family key A: each unique parent set = one family, childIds = the children sharing that set.
3. Family key B: each spouse pair (sorted pair) that does NOT appear as an A key (same subset) = a family without children, childIds empty.
4. The family units are passed to computeFamilySizeStats.

## Scope EXACTLY 2 files

1. server/index.ts, ADD-ONLY one route + a local family-formation helper (v284 generations pattern, no new server file).
2. src/server/stats/family-size-api.test.ts NEW, min 10 cases, harness following living-stats-api (prisma mock via vi.hoisted + express on an ephemeral port + native fetch).

## Response and headers

- 200 aggregate payload: { average, median, max, distribution, familyCount, excludedCount }. A module null (NO families) is represented as familyCount 0, average and median null, max 0, distribution all 0 (PM decision).
- Cache-Control private no-cache + ETag STRONG over the body hash, 304 repeats both (RFC 9111 addendum, v281 v284 pattern).
- requireAuthStatsLiving (401 challenge Bearer) + guardTreeAction view_tree (403).
- No individual fields (gap 3, aggregate non-PII only).

## MANDATORY test cases (min 10)

401 without credentials; 403 non-member; 404 no tree; 200 spouse pair with children, two-parent dedupe; childless pair lands in the zero bucket; single parent without spouse; child with two parents and no spouse link; tree with no relations at all (null shape); 304 repeats the ETag and Cache-Control; response keys without individual fields; families with a broken relation of another type are ignored.

## Gates

npm run build rc 0 BEFORE vitest, dedicated min 10/10, genealogy folder 2049/2049 with no regression, tsc rc 0, eslint delta rc 0, em dash 0 in the delta, pure core guard 0 hits, name-only scope EXACTLY 2 files, touching schema, the lockfile, src or UI is FORBIDDEN. Self-merge is FORBIDDEN. QA R1 by PM once the push is stable, or the 75-minute salvage threshold.
