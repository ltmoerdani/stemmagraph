# STG v179-ii phase i: alias note in search results

Branch: improve/stg-v179-ii-search-results-alias
Commit: 55e3af9

## Files changed
- src/components/FamilyTree/FamilyTable.tsx (add-only, aliasDisplay import, useMemo searchAlias, a note span in the searchResultsFor area)
- src/components/FamilyTree/MemberCardGrid.tsx (add-only, aliasDisplay import, useMemo searchAlias, a note span in the search results area)
- src/components/FamilyTree/search-alias-note.test.tsx (new, 8 cases)

## Verification
- npx vitest run src/components/FamilyTree/search-alias-note.test.tsx: 8/8 pass
- npx vitest run src/components/Sidebar/alias-ui.test.tsx (phase i anchor): 8/8 pass
- npx vitest run src/components/FamilyTree/__tests__/search-wiring.test.tsx: 7/7 pass (old wiring regression)
- npx tsc --noEmit: rc 0
- npx eslint (3 files): rc 0, 1 pre-existing warning in FamilyTable.tsx (set-state-in-effect, NOT from this change)
- grep em dash in the diff: 0
- Full suite src/lib/genealogy + src/components/FamilyTree + src/components/Sidebar: 5 failing files (MemberEditModal.dedup-warning, MemberEditModal.regrant, ImportControls.citation-wiring) confirmed PRE-EXISTING on the develop baseline 3e39dd7 via a separate git worktree, unrelated to this branch change.

## Prohibitions
Did not touch kinship-alias-note.ts, kinship-aliases.ts, kinship-alias-phrase.ts, search-filter.ts, kinship-calc, kinship-labels, kinship-phrase. NO new dependency.
