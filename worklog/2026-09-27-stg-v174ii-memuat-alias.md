# Worklog: STG v174-ii MEMUAT-ALIAS (attempt 3)

Branch: improve/stg-v174ii-memuat-alias (from develop ccc022dc)

Commits:
1. 2ca2d34 - test(genealogy): 3 core cases for the memuat aliases dansanak and dansa-dansi (early commit, pushed immediately)
2. 1a1cff3 - feat(genealogy): sibling alias entries dansanak and dansa-dansi plus 12 complete test cases

Files changed:
- src/lib/genealogy/kinship-aliases.ts (add-only, 2 new entries: dansanak, dansa-dansi, kind sibling)
- src/lib/genealogy/kinship-aliases-memuat.test.ts (new, 12 cases)

Verification results:
- vitest (5 alias files): 74/74 pass
- tsc --noEmit: rc 0
- eslint (scoped to 2 files): rc 0
- em dash in the diff: 0

Both commits are already pushed to origin. No merge into develop/main. Waiting for a QA/PM order.
