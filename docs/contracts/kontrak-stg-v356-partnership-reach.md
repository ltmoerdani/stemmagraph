# CONTRACT V356-STG-PARTNERSHIP-REACH Phase I (PURE module)

Project: Stemmagraph. Pillar: tree statistics (pillar 2 of VISION-stemmagraph). Date: 2026-10-22.
Work branch: `improve/stg-v356-partnership-reach` from origin/develop 77bd1c5. Type: ADD-ONLY 2 new files (module + test) plus this contract on the branch.

## Anchor

magicsunday/webtrees-statistics (open-source, GPL-3.0) `src/Support/Calc/PartnershipChains.php` accessed by web_fetch on 22 Oct 2026: a pure PHP module that splits the partnership adjacency graph (`xref => [spouse xref...]`, FAMS edges) into connected components, reporting only components with MIN_GROUP_SIZE = 3 people (a single couple is not a chain). `largestGroup()` returns members sorted in byte order plus edges = the number of degrees / 2. `longestChain()` computes the component diameter via DOUBLE BFS with full determinism: the first BFS starts from the smallest xref node, the farthest endpoint tie-breaks to the smallest xref in byte order, the path is normalised to its lexicographic orientation, and between components of equal length the smallest lexicographic xref order wins. `highestDegreeMember` (in PartnershipReachRepository.php) picks the hub with the highest degree, tie-breaking to the smallest xref. Source evidence is stored in notes/research-084.

## Anti-Duplicate Check (verified first-hand by PM 22 Oct)

Grep `partnership-reach|partnershipReach|hubDegree|hub-degree|longestChain|longest-chain` returns NONE in src/ server/ docs/ GOAL_HISTORY.md drafts. Substantively different from: v298 most-influential-ancestors (ancestor ranking by number of transitive descendants in the parent-child graph), v300 top-largest-families and top-grandchild-families (family ranking by children and grandchildren), family-size-stats (nuclear family size distribution), v354 family-status (status per member). A husband-wife partnership graph with connected components, path diameter, and degree hub does not exist yet.

## Specification of the PURE module `src/lib/stats/partnership-reach.ts`

- Input: `pairs: PartnershipPair[]` with `{ pairId: string; a: string; b: string }` (partnership id plus two member ids). The module builds an internal symmetric adjacency from the pairs, without external imports, without I/O, without Date.now, deterministic.
- Strict parser pattern v355: a malformed pair shape (not an object, pairId/a/b not a string, a equal to b) THROWS an indexed `Error` with prefix `partnership-reach`. A duplicate pairId also THROWS. A duplicate identical edge (the same a-b regardless of order) is silently deduped (counted as 1 edge).
- A pair whose member never appears in another pair stays a valid degree-1 node.
- Connected components: iterative BFS with an explicit queue, only components with at least 3 people enter the result. Members of each component are sorted in ascending byte order. The component list is sorted by member count descending, tie-breaking to the smallest xref.
- Output: `{ largestGroup: { members: string[]; edges: number; hubId: string; hubDegree: number; longestChain: string[] } | null; componentCount: number }`. No component passes the threshold: `largestGroup` null, `componentCount` 0, without a throw.
- edges = the sum of member degrees / 2 (integer). hub = the member with the highest degree in the largest component, tie-breaking to the smallest id in byte order. longestChain = the diameter path of the largest component via deterministic double BFS following the anchor pattern: BFS 1 from the smallest member looks for the farthest endpoint (tie-break smallest id), BFS 2 from that endpoint looks for the maximum distance, the candidate path is reconstructed through the parent map, normalised to its orientation (compare with the reverse, keep the lexicographically smaller), and between candidates of equal length pick the smallest id order. The path length is capped at 100 as a safeguard.
- `componentCount` counts ALL components that pass the threshold of 3, not only the largest.
- vitest test `partnership-reach.test.ts` at least 16 cases: happy path single chain, threshold of 3 people (a 2 person component rejected), two components the largest wins, tie between equally sized components picks the smallest xref, edges counted correctly on a star graph, hub picks the highest degree, hub tie picks the smallest id, longestChain straight chain, longestChain Y branch picks the diameter, path orientation normalisation (a mirror gives the same result), input order determinism with shuffled input, parser throw prefix when a pair is not an object, parser throw when a equals b, parser throw on duplicate pairId, dedupe of a double edge, empty input.

## Gates (mirror v349 to v355)

`npm ci`, `npm run build` (vite, without DATABASE_URL), `npm run lint`, `npx tsc --noEmit`, dedicated vitest fully passes, the `src/lib/stats` regression does not lower the baseline, em dash 0 in all files, lockfile and package.json unchanged, pure-core guard passes. FORBIDDEN to merge into develop yourself.
