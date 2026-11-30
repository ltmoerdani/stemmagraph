# v132-i: official test fixture maximal70.ged for multi-value RESN

Date: 2026-09-21 03:40 UTC+7. Repo: Stemmagraph. Branch: improve/stg-v132-resn-maximal-fixture (base origin/develop aa6f087, hard-reset before starting).

## Commits
- 7d30064 test(gedcom): end-to-end multi-value RESN validation via maximal70.ged. Push origin OK (aa6f087..7d30064).

## Files
- Only 1 new file: src/lib/gedcom/rt-resn-maximal.validation.test.ts (127 lines).
- Zero changes to existing files (per the hard scope prohibition).

## Test content (6 cases)
1. FAM @F1@ parses with RESN verbatim 'CONFIDENTIAL, LOCKED'.
2. INDI @I1@ parses with RESN verbatim 'CONFIDENTIAL, LOCKED'.
3. applyResnToPrivacyStatus('CONFIDENTIAL, LOCKED') = 'private' (via parseResnList).
4. applyResnToPrivacyStatus('PRIVACY') = 'private'.
5. buildImportPlan gives privacyStatus 'private' for I1.
6. RESN absent (null/undefined/'') without throw, result null, and a member without RESN has no privacyStatus in the plan.

Network pattern: fetch gedcom.io + the GitHub mirror, strip BOM, skip with a message when both sources fail. This sandbox has network access, so the test runs fully without skipping.

## Gates
- npx vitest run src/lib/gedcom/rt-resn-maximal.validation.test.ts: 6 pass, 0 fail, 0 skip.
- npx vitest run src/lib/gedcom: 376 pass, 0 fail (32 files, above the 370+ baseline).
- npx tsc --noEmit: exit 0.
- npx eslint src/lib/gedcom/rt-resn-maximal.validation.test.ts: exit 0.
- Em dash (U+2014) across the diff origin/develop..HEAD: 0.

## Status
Done, already pushed to origin. Waiting for QA Dino.
