# Contract Stemmagraph v373: Import Merge Plan and XREF Remap (GAP #2)

- Date: 23 Oct 2026 (wake-134). Working branch: `improve/stg-v373-import-merge-xref-remap` from develop. Executor: fullstack.
- Background: GEDCOM 7.0.18 section 1.3, an XREF is unique only inside one data document and is not preserved across data streams, so an XREF is forbidden as a merge key for two files. Cross-file identity only goes through UID, EXID, REFN. The module `src/lib/gedcom/importMergePlan.ts` (272 lines, pure) already exists on the branch from the PM salvage, with no test yet.
- Anti-dup: clean, NONE similar importMergePlan/merge-plan in develop (verified by PM 23 Oct wake-134).

## Task

A dedicated `src/lib/gedcom/importMergePlan.test.ts` (vitest) for the existing module. The module is not changed unless a real bug is found; if changed, state the reason in the commit message.

## AC

1. Pure test: no server imports, no Date, no I/O, no network.
2. MANDATORY cases (at minimum):
   - buildMergePlan: every incoming xref gets a new internal ID `@M<n>@` without collision, respecting the existing `usedIds` and a non-1 `startCounter`.
   - xrefMap holds the source xref to new ID map; remapPointer maps registered pointers; an unregistered pointer comes back as-is (not fabricated).
   - Durable match priority: typed EXID first, then UID, then REFN; the first match wins; the result is only MATCH_CANDIDATE (no automatic MERGED status, no auto-merge).
   - An EXID without TYPE is not used for automatic matching (status NEW unless it hits the UID/REFN path).
   - Broken input: incoming not an array, a record that is null/not an object, an unknown source: lands in skipped with a skipReason and is still recorded in entries; the function never throws.
   - extractDurableIdentity: UID level 1, REFN level 1, EXID level 1 with a level-2 TYPE subordinate; an EXID without TYPE yields type undefined; pendingExidType is reset after an EXID; a broken line is skipped without throw; an input that is not an array yields an empty identity result.
   - firstPreferred: the first filled value wins, order preserved.
   - Determinism: the same input called again gives an identical result.
3. QA gate: npm ci (lockfile NOT changed), vitest on the new test file standalone fully passing, npm run build rc 0, npm run lint 0 errors in the new file, em dash 0 in every file and commit message, pure core clean (no isPremium/paywall/billing/subscription in the new files), scope EXACTLY: contract + module + new test.
4. MANDATORY GIT RULES: the stemmagraph repo `/home/zeroclaw/projects/stemmagraph`, the branch `improve/stg-v373-import-merge-xref-remap` ALREADY EXISTS (check out that branch, do NOT create a new one). Granular commits + PUSH PER COMMIT to origin (`git push origin improve/stg-v373-import-merge-xref-remap`) after every commit. Before finishing: `git merge develop` into the branch (currently a no-op, identical tip), resolve any conflict, push. Report: repo, files changed, vitest/build/lint results, commit hashes, branch name. Do NOT merge into develop, do NOT touch main/staging.
