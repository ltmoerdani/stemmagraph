# Contract Stemmagraph v375: Import Merge Statistics (a post import-merge summary, continuation of GAP #2)

Date: 23 Oct 2026, wake-136. Contract author: PM Ardi. Basis: the Sena v374 Import Statistics draft (reports/draft-goal-stg-v374-import-statistics-2026-10-23.md) validated inline with VISION-stemmagraph (family statistics pillar, import chain GAP #2), with a scope adaptation by PM (see below). The reporting pattern is modelled on the Gramps importer (one plugin per format, a post-import report), NOT a copy of its implementation.

## Context
v373 (develop, 8a09718) produces buildMergePlan: entries with status NEW/MATCH_CANDIDATE/SKIPPED plus xrefMap plus skipped. applyImportPlan produces ImportApplyReport: createdMembers, duplicateXrefs, failedMembers, createdRelations, skippedRelations with reasons, failedRelations, memberWarnings. That result has no human-readable summary yet. This item adds a PURE module summarizing post import-merge statistics, WITHOUT touching the v373 semantics and without I/O.

## Deliverable (at most 2 new files, no changes to other files, no lockfile change)
1. src/lib/stats/import-merge-statistics.ts (pure module)
2. src/lib/stats/import-merge-statistics.test.ts (vitest, at least 14 cases)

## Input: computeImportMergeStatistics(payload)
An object with three parts (field names aligned with the real types in importMergePlan.ts and applyImportPlan.ts):
- plan: { entries: Array<{ source: 'INDI' | 'FAM', status: 'NEW' | 'MATCH_CANDIDATE' | 'SKIPPED', matchType?: 'EXID' | 'UID' | 'REFN' }>, skipped: Array<{ source: 'INDI' | 'FAM' }>, xrefMap: Record<string, string> }
- report: { createdMembers: Array<{ xref?: string }>, duplicateXrefs: Array<string | undefined>, failedMembers: Array<{ xref?: string, error: string }>, createdRelations: number, skippedRelations: Array<{ reason: string }>, failedRelations: Array<{ error: string }>, memberWarnings: Array<{ warning: string }> }
- treeBefore: { persons: number, families: number }

## Output: a single summary block with stable keys
personsIncoming, familiesIncoming, personsNew, familiesNew, matchCandidates { total, byEXID, byUID, byREFN }, skippedInput { total, byReason }, xrefsRemapped, duplicatesDetected, membersFailed, relationsCreated, relationsSkipped { total, byReason }, relationsFailed, memberWarnings { total, byWarning }, treeBefore { persons, families }, treeAfter { persons, families }, delta { persons, families }.

## Number rules
1. Distinct counting: duplicatesDetected = the number of DISTINCT xrefs in duplicateXrefs (referencing the v372 case 8 precedent: trim plus skip plus dedup = distinct). xrefsRemapped = the number of xrefMap keys.
2. MANDATORY invariant: personsIncoming = personsNew + matchCandidates.total + skippedPersons; familiesIncoming mirrors the same. Incoming = entries plus skipped per source.
3. treeAfter = treeBefore + New per category; delta = New. MATCH_CANDIDATE does not grow the tree (a candidate is NOT a merge, that decision belongs to the caller).
4. byReason and byWarning: string keys sorted ASC (deterministic); no entries = an empty object.
5. Every number is a non-negative integer.

## Strict parser (v370/v373/v374 pattern, prefix import-merge-statistics)
THROWS an indexed Error (NOT silently filtered) for: payload, plan, report or treeBefore not an object; the seven arrays in plan/report not arrays; an entry not an object or with an invalid source or status; xrefMap not an object of string to string; createdRelations, treeBefore.persons or treeBefore.families negative or non-integer or missing; reason, warning or error not a string. An empty input (empty arrays, empty xrefMap, treeBefore 0 0) is VALID: zero output, treeAfter equal to treeBefore, delta 0.

## MANDATORY test cases (at least 14)
(1) an empty valid import gives zeros and delta 0; (2) a mix of INDI/FAM NEW; (3) the byEXID byUID byREFN breakdown always has complete keys even when one path is zero; (4) skippedInput byReason; (5) stacked remaps: many xrefMap keys still counted as distinct keys; (6) all duplicates: duplicatesDetected distinct, created zero; (7) partial errors: some failedMembers without breaking the created count; (8) distinct counting per the v372 case 8 precedent (repeated duplicateXrefs counted once); (9) the personsIncoming invariant; (10) the familiesIncoming invariant; (11) delta and treeAfter; (12) memberWarnings byWarning; (13) an invalid payload throws indexed; (14) negative numbers throw; (15) non-integers throw; (16) byReason keys sorted ASC deterministically across input order.

## Style and git
Em dash 0 in every file and commit message. Code comments in Indonesian, following the other stats modules. Granular commits and PUSH PER COMMIT to origin. Do NOT merge into develop: PM orders the merge after QA.

## Scope adaptation vs the Sena draft
The draft asked for the entity categories person family source note. The real pipeline only has INDI and FAM (MergePlan v373), so this item's scope is person plus family; the source and note categories are deferred until a SOUR SNOTE parser exists (candidate for the next slot). The adaptation is recorded as open, NOT silently trimmed.

## Sources
1. Sena v374 Import Statistics draft, PM workspace, 23 Oct 2026.
2. The Gramps importer directory, https://api.github.com/repos/gramps-project/gramps/contents/gramps/plugins/importer?ref=master , accessed 23 Oct 2026.
3. notes/920 session 635: GEDCOM 7.0.18 section 1.3, XREF unique per data document.
4. develop: src/lib/gedcom/importMergePlan.ts and src/lib/gedcom/applyImportPlan.ts (source of the input shapes).
