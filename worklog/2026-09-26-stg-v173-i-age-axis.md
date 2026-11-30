# STG v173-i AGE-AXIS (2026-09-26, finished ~10:45 UTC+7)

Repo: Stemmagraph. Branch: improve/stg-v173-i-age-axis (base origin/develop ebab659).

## Work done
- New file: src/lib/genealogy/kinship-age-axis.ts. Pure, without react/zustand/prisma/server imports. Exports: the AgeAxis type, resolveSiblingAgeAxis (no throw, unknown when NONE/invalid/identical), resolveAgeCompositePhrase with a table of 7 composites: the six official sub-entries of the adik page of KBBI edition III (dictionaryRecorded true) plus kakak ipar (elder sibling-in-law, a productive composition; dictionaryRecorded false, notes 404). Normalization following kinship-aliases.
- New file: src/lib/genealogy/kinship-age-axis.test.ts, 17 cases. (Commit message 805da0b says 19, a miscount while writing the message; the correct number is 17 per vitest.)
- The age axis as an attribute; the 13 v136 kinds are untouched. Five other kinship files untouched, lockfile unchanged.

## Commits (push origin + github)
- af54dd6 feat(genealogy): pure module for the sibling age axis and age phrase composites
- 805da0b test(genealogy): age axis cases (message says 19, factual 17)
- 5f4ad4b test(genealogy): fix the integration assertion direction for adik bungsu (A born 2001, later than 1998, means younger; the initial expectation wrongly said older)

## Verification
- vitest src/lib/genealogy: 329/329 passing (baseline 312 + 17 new, 22 files), rc 0
- tsc --noEmit: rc 0
- eslint on both new files: rc 0
- em dash in the diff ebab659..HEAD: 0

## Process notes
- The file_write/file_read tools kept failing on the path parameter throughout the session; both files were written via a shell heredoc.
- notes/401 and 404 were not found inside the repo; the AC content was taken from the PM task description.
- Status: done, waiting for QA.
