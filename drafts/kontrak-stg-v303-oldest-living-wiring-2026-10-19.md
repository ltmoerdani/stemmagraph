# Contract v303-STG-OLDEST-LIVING-WIRING (phase iii)

Repo: stemmagraph. Branch: improve/stg-v303-oldest-living-wiring (from develop 4437543).
Vision: Stemmagraph pillar 2 statistics; continuation of the chain v301 (pure module) + v302 (API).
Source: backlog candidate from the Sena wake-55 draft, validated by PM wake-57.

## Scope EXACTLY 4 files, ADD-ONLY on 3 existing files + 1 NEW test file

1. src/lib/adapters/types.ts: interface OldestLivingEntryDto { id: string; ageYears: number }
   and the method getOldestLiving(treeId: string): Promise<OldestLivingEntryDto[]> on StatsApi.
   Add-only, without changing existing lines.
2. src/lib/adapters/rest.adapter.ts: getOldestLiving implementation, EXACT pattern of
   getFamilySizeStats (line 475): this.request('GET',
   /trees/encode(treeId)/stats/oldest-living), errors propagate without a local catch.
3. src/components/Sidebar/StatsSidebar.tsx: state oldestLiving + oldestLivingLoaded,
   EXACT pattern of family-size (v290): useEffect getStatsApi + getOldestLiving while
   currentFamilyTreeId exists, cleanup cancelled on unmount, the section renders ONLY while
   oldestLivingLoaded AND the array is not empty, after the family-size section. Show
   at most 10 entries: rank, ageYears as a number, no names (server payload without PII).
   i18n labels for the id and en locales in block stats.oldestLiving, title e.g. 'Anggota hidup tertua' (oldest living members).
4. src/components/Sidebar/__tests__/StatsSidebar.oldest-living.test.tsx NEW: min 10
   cases, pattern exactly as v290: vi.hoisted store mock, vi.mock of the adapters index and the i18n
   bundle for two locales; render the ranked list 1..N + age, success, empty not rendered,
   api null, empty treeId, fetch failure, initial loading not rendered, locales id and en.

## Prohibitions
- Do NOT touch: the v301 pure module, the v302 server route, the existing StatsSidebar
  parts beyond the add-only state/useEffect/section, schema, lockfile.
- No self-merge. Early commit at minute 5-10, granular commits, push origin branch.

## Gates (mirror v290 v298)
npm ci; npm run build rc 0 BEFORE vitest; dedicated >= 10/10; regression
src/lib/genealogy + src/lib/stats, NO failures other than load flakiness (serial rerun MANDATORY);
tsc rc 0; eslint delta rc 0; em dash 0 in every delta; scope 4 files.

## QA R1
Once the push is stable (origin tip ahead of base) or the 75-minute salvage threshold.
