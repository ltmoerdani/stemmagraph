# STG v232-i: kalimbubu simada dareh alias (improve/stg-v232i-alias-simada-dareh)

Date: 2026-10-04, around 20:45 WIB

## Context
- The branch already existed on origin, created by PM from develop tip 59fa6136. Checkout + pull, already up to date.
- The working tree at checkout held residue from a previous attempt (a TRI-SOURCE alias note, a partial 15/16 bump, an untracked test file). Cleaned up to the dual-source contract before committing.

## Work done
- Commit 1 (d7bb2ee): kinship-aliases.ts adds exactly 1 key 'kalimbubu simada dareh' (marriage, depth 1, Karo, note DUAL-SOURCE: Ginting 2017 OSF DOI 10.31227/osf.io/mz6kh_v1 lines 2095-2096 and 3212-3213 + JAMPARING Rambe 2025 DOI 10.57235/jamparing.v3i1.4771 line 196). Plus the new test file kinship-aliases-simada-dareh.test.ts, 14 cases (positive kind/depth, normalization, negative simada/dareh homonyms, negative other regions, negative formula fragments, anak beru reciprocity, DOI evidence, non-regression of kalimbubu and puang kalimbubu, the 29-key alphabetical insertion guard).
- Commit 2 (7a93a12): bump the toBe(28) guard to toBe(29) in 15 Karo key-counting test files.

## Important finding
- grep toBe(28) at HEAD finds 16 test files. One of them, kinship-aliases-kakak-feminin.test.ts line 100, is the global sibling kind total counter (28), NOT a Karo key counter. It was mistakenly bumped to 29 (gate 2 red: expected 28 to be 29) and then restored to 28.

## Gates
- vitest standalone: 14/14 pass
- vitest src/lib/genealogy: 1126/1126 pass, 0 fail (basis 1112, up 14)
- tsc --noEmit: rc 0
- lint: rc 1, delta 0 from baseline (first-hand: origin/develop is also rc 1, 15 problems, the same 2 parsing errors in .qa-archive/)
- diff origin/develop..HEAD em dash: 0
- merge origin/develop: already up to date

## Status
Final push 7a93a12 on origin (verified by ls-remote). No merge into develop/main.
