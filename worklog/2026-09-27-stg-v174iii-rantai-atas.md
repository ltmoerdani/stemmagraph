# STG v174-iii: the upper chain of the upper generation + guard (anti-dead)

Repo: stemmagraph. Branch: improve/stg-v174iii-rantai-atas (from develop a84f0bc).

## Commits
- 8bc1916 feat(genealogy): add the buyut ri and buyut jw dialect-qualified ancestor aliases (add-only, notes/417)
- 1be1467 test(genealogy): 12 cases for the upper buyut ri/jw chain, homonym guard, add-only count (v174-iii)

## Files changed
- src/lib/genealogy/kinship-aliases.ts: adds 2 new entries (add-only): 'buyut ri' (ancestor depth 4 region Ri) and 'buyut jw' (ancestor depth 3 region Jw). Older entries untouched.
- src/lib/genealogy/kinship-aliases-rantai.test.ts: new, 12 cases.

## Verification (06:06 WIB)
- vitest 6 alias files (5 existing + new): 6 files passed, 86 tests passed.
- tsc --noEmit: rc 0.
- eslint scoped to the 2 changed files: rc 0.
- em dash in the diff a84f0bc..HEAD: 0 occurrences.
- git status clean, origin in sync at 1be1467.

## Notes
The develop lemma-count baseline (a84f0bc) turned out to be 39, NOT 32 as the initial draft test assumed; corrected to 41 (39+2) before it passed. Recorded here for historical accuracy, NOT a re-revision of the task.

Time: 06:01 branch start, 06:05 test written, 06:06 first push, 06:07 all gates pass.
