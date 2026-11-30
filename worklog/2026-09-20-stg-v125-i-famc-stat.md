# Worklog 2026-09-20: STG v125 phase i FAMC-STAT (Stemmagraph)

- Time: ~11:10 WIB
- Repo: /home/zeroclaw/projects/stemmagraph
- Branch: improve/stg-v125-i-famc-stat (from develop 983699b)
- Commits: 3277595 feat(gedcom) pure FAMC-STAT module; 9fb6751 test(gedcom) 23 cases
- Files: src/lib/gedcom/famcStat.ts (new, 110 lines), src/lib/gedcom/famcStat.test.ts (new, 292 lines)
- Content: parseFamcStat (3-value enum, invalid ignored + warning, duplicates use the first), serializeFamcStat + serializeFamcStatStruct (NONE = no STAT line)
- Verification: vitest src/lib/gedcom 302/302 passing (23 files, including 23 new tests); tsc --noEmit rc 0; eslint rc 0; em dash in the diff 0; pure core guard src/ server/ 0 hits
- Merge develop into the branch: up to date, no conflicts; push origin ok
- Did not touch server/index.ts, the prisma schema, commercial files; no commit to main
- Note: 3 rounds of test fixes (GEDCOM line level in the fixture, null vs undefined payload assertions), NOT a module behaviour change
