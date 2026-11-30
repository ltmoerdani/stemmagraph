# Contract Stemmagraph v376: Import Undo Plan (a post-import reversal plan, continuation of the GAP #2 chain)

Date: 23 Oct 2026, wake-136 continuation. Contract author: PM Ardi. Basis: the Sena v375 Import Undo/Rollback backup draft (deposited on the improver side at wake-135, substance adopted by PM after the dispatch died), an independent PM pipeline fill after v375 closed. Conceptual basis: applyImportPlan in two phases (members first, then relations, an honest per-entry ImportApplyReport) yields createdMembers with real internal ids; a safe undo only touches what the LAST import CREATED, NOT a universe-wide revert.

## Context
v375 (0bfa946 on develop) closed post-import reporting. The natural follow-up need: an operator imports the wrong file and wants to return the tree to its pre-import state WITHOUT touching old data. A partial undo with explicit internal ids satisfies that without a DB transaction mechanism.

## Deliverable (at most 2 new files, no changes to other files, no lockfile change)
1. src/lib/gedcom/importUndoPlan.ts (pure module)
2. src/lib/gedcom/importUndoPlan.test.ts (vitest, at least 15 cases)

## Input: buildUndoPlan(payload)
An object with two parts:
- report: the real ImportApplyReport shape from applyImportPlan.ts: { createdMembers: Array<{ xref?: string, id: string }>, duplicateXrefs: Array<string | undefined>, failedMembers: Array<{ xref?: string, error: string }>, createdRelations: number, skippedRelations: Array<{ memberXref: string, relatedXref: string, reason: string }>, failedRelations: Array<{ memberXref: string, relatedXref: string, error: string }>, memberWarnings: Array<{ xref?: string, warning: string }> }
- existingIds: Array<string> (all internal ids that exist in the tree BEFORE the import runs)

## Output: a single structured UndoPlan block
memberIdsToDelete: internal ids in input order without duplicates, only the ids the last import REALLY created (present in createdMembers AND absent from existingIds). relationCountToReverse: createdRelations as-is (an aggregate number; the wiring layer reverses each real relation). safe: boolean true only when every id in createdMembers is absent from existingIds. conflicts: array { id, detail } for every createdMembers id that ALREADY exists in existingIds (a sign of an id collision; the undo is FORBIDDEN from touching that id, the detail names the existing-tree conflict).

## Number rules
1. memberIdsToDelete = the distinct createdMembers.id values that are not members of existingIds, the first-occurrence order preserved.
2. conflicts without entries = an empty array, safe = conflicts.length === 0.
3. duplicateXrefs, failedMembers, skippedRelations, failedRelations, memberWarnings do NOT change the undo plan (they are NOT successful import work); only createdMembers and createdRelations are reversed.
4. Pure module: no DB, no system Date, no IO, never throws on a bad input shape: a bad shape yields the empty plan { memberIdsToDelete: [], relationCountToReverse: 0, safe: false, conflicts: [{ id: '', detail: 'invalid-input' }] }.

## wake-136 amendment clarification (a PM correction of the original case 12)
An empty report (an empty createdMembers array with every field of the correct type) is a VALID EMPTY IMPORT, NOT a bad shape: the plan comes out empty with safe true and an empty conflicts array, because nothing created means nothing reversed and no conflict. The invalid-input marker is ONLY for a genuinely bad shape: payload not an object, report not an object, existingIds not an array, or createdMembers not an array (a missing field or a wrong type).

## MANDATORY test cases (at least 15)
(1) a clean import puts every new id into the delete list in input order; (2) duplicate ids in createdMembers are removed; (3) an id already in existingIds lands in conflicts and LEAVES the delete list; (4) safe true without conflicts; (5) safe false with conflicts; (6) relationCountToReverse mirrors createdRelations; (7) failedMembers does not affect the plan; (8) skippedRelations does not affect the plan; (9) duplicateXrefs does not affect the plan; (10) createdMembers without an xref is still processed through its id; (11) an empty existingIds means every created one enters the delete list; (12) an empty report yields the empty plan safe false invalid-input; (13) various bad shapes (null, array, missing field, wrong type) all yield the empty plan without throw; (14) the delete list order is deterministic across the input order of existingIds; (15) a partial conflict combination: some ids conflict, some are clean.

## Style and git
Em dash 0 in every file and commit message. Code comments in Indonesian, following the other stats modules. Granular commits and PUSH PER COMMIT to origin. Do NOT merge into develop: PM orders the merge after QA.

## Non-goals
Without a real delete execution (the wiring layer injects io, applyImportPlan pattern). Without a multi-step undo (one last import only). Without touching the v373/v375 semantics. Without commercial code (PURE CORE).

## Sources
1. The Sena v375 Import Undo/Rollback backup draft, improver side, substance adopted at wake-136.
2. src/lib/gedcom/applyImportPlan.ts on develop (ImportApplyReport, the real input shape).
3. develop 0bfa946 (v375 import merge statistics).
