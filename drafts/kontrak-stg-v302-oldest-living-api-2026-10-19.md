# CONTRACT v302-STG-OLDEST-LIVING-API PHASE II (drafted by PM Ardi, 19 Oct 2026)

Status: LOCKED. Branch: improve/stg-v302-oldest-living-api from origin/develop 71a1d55. Executor: fullstack (Raka). QA R1: PM first-hand. Self-merge is FORBIDDEN.

## BACKGROUND
Phase i v301 CLOSED END-TO-END, merged as 71a1d55 (QA R1 by PM: build 0, dedicated 13/13, genealogy 2106/2106, tsc 0, eslint 0, em dash 0). The pure module computeOldestLiving lives in src/lib/stats/oldest-living.ts (OldestLivingMember id birthDate isAlive; output OldestLivingEntry id ageYears ordered by age DESC, tie birthDate ASC, id ASC; topN default 10, topN<=0 empty).

## SCOPE: EXACTLY 2 FILES
1. server/index.ts: ADD-ONLY one route GET /api/v1/trees/:treeId/stats/oldest-living. Touching other lines is FORBIDDEN.
2. src/server/stats/oldest-living-api.test.ts: NEW, min 12 cases.

## ROUTE AC (pattern exactly as v291/v293, cache pattern as v288)
1. Handler: requireAuth + guardTreeAction(userId, treeId, 'view_tree'); 401/403/404 following the repo pattern (g.statusCode, g.code, g.message).
2. Query: prisma.familyMember.findMany({ where: { treeId }, select: { id: true, birthDate: true, isAlive: true } }). NO relations, NO other fields.
3. Server filter: candidate isAlive true AND privacyStatus NOT equal to 'private'. privacyStatus MUST be included in the select. A member with privacyStatus 'private' is NOT ALLOWED to appear in the output even when the oldest. (Consistent with src/lib/privacy/exportPrivacyGate.ts: private = redact.)
4. Mapping to computeOldestLiving(members, topN). topN comes from the ?topN query, integer 1 to 50, default 10. Non-integer or out of range: 400 { code: 'INVALID_TOP_N' }.
5. Output: { results: [ { id, ageYears } ] }. Including name, birthDate or any other PII field in the body is FORBIDDEN (gap 3, v268 pattern). id is explicitly allowed because the pure module returns id and the phase iii UI needs a join on the authorized client side.
6. Cache: private no-cache + strong sha256 ETag over the body + explicit If-None-Match 304, pattern exactly as stats/living lines 1780 to 1802.
7. Error 500: { code: 'OLDEST_LIVING_API_ERROR' }.

## TEST FILE AC (min 12 cases, pattern src/server/stats/family-size-api.test.ts, no real DB)
- 200 happy path, multiple members ordered by age DESC.
- topN default 10.
- a valid topN truncates the result.
- topN 0 and topN 51 and topN 'abc' each yield 400 INVALID_TOP_N.
- candidates with isAlive false are excluded.
- birthDate null or a broken format is excluded by the module, the route still returns 200.
- privacyStatus 'private' is excluded even when the oldest (MANDATORY).
- privacyStatus 'shared' passes.
- 401 without a session.
- 404 when the tree does not exist.
- 304 when If-None-Match matches.
- 500 when prisma.findMany rejects.

## PROHIBITIONS
Do not touch the pure module oldest-living.ts, schema, lockfile, other routes, storage, files outside the 2 files. Commercial code is FORBIDDEN (pure core guard).

## GATES QA R1 (mirror v301)
npm run build rc 0 BEFORE vitest; dedicated vitest 12/12; regression of folder src/lib/genealogy, baseline 2106/2106 with NO failures; npx tsc --noEmit rc 0; npx eslint delta rc 0; em dash 0 in the delta; scope diff vs develop EXACTLY 2 files; pure core guard 0 hits.
