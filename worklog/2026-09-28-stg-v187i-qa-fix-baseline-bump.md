# Worklog: STG v187-i QA-fix baseline bump

Date: 2026-09-28 12:56 WIB
Branch: improve/stg-v187i-alias-nande
Repo: /home/zeroclaw/projects/stemmagraph

## Context
PM QA found 3 baseline characterizations not bumped after adding 1 nande entry (v187-i, region Karo, depth 1, kind sibling).

## Changes
- src/lib/genealogy/kinship-aliases-kakak-feminin.test.ts: the title and the total sibling entry expectation 27 becomes 28.
- src/lib/genealogy/kinship-aliases-karo.test.ts: the kaka negative case, Karo area 4 becomes 5, the region list gains nande.
- src/lib/genealogy/kinship-aliases-kakak.test.ts: the masculine kakak cluster case, total depth 1 25 becomes 26.

Only 3 title and expect lines changed, no other file touched.

## Commit
cc282a4e5ab28b4847f1804dd8a35748d6ccb811
test(genealogy): bump 3 baseline characterizations, sibling 27 to 28, karo 4 to 5, depth1 25 to 26 after v187-i

## Verification
npx vitest run src/lib/genealogy
Test Files: 38 passed (38)
Tests: 569 passed (569)
Duration: 75.98s
Up from the previous baseline of 565 pass and 4 fail, now 0 fail.

## Push
git push origin improve/stg-v187i-alias-nande succeeded. The remote SHA matches local: cc282a4e5ab28b4847f1804dd8a35748d6ccb811.

## Status
Done. No merge performed, develop untouched.
