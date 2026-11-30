# Contract Stemmagraph v377: Import Undo Wiring (the undo executor + the undo button in ImportControls)

Date: 23 Oct 2026 (wake-138). Contract author: PM Ardi. Working branch: `improve/stg-v377-import-undo-wiring` (ALREADY created by PM from develop, ced3680). Executor: fullstack (Raka).

## Basis
- v376 merged (ced3680): the pure module `buildUndoPlan` in `src/lib/gedcom/importUndoPlan.ts` produces an `UndoPlan` (memberIdsToDelete, relationCountToReverse, safe, conflicts) from an ImportApplyReport + existingIds. There is no real execution yet and no undo path to the user (anti-dup clean, verified by PM: NONE applyUndoPlan/undoImport/UndoBanner in develop).
- VISION Stemmagraph: data permanence, GEDCOM native, a pure product. Import undo = a mandatory emergency exit for large-scale actions (NN/g heuristic #3 anchor, Sena wake-138 evidence).
- GEDCOM 7.0.18: an XREF is not preserved across streams, record identification must go through the internal DB id (already satisfied by v376 via createdMembers).

## Scope
1. New module `src/lib/gedcom/executeUndoPlan.ts` (wiring layer, applyImportPlan pattern: io injected, no server/ imports, no system Date, never throws):
   - `executeUndoPlan(plan, treeId, io)` accepts an UndoPlan (any shape, validated at the shape level), treeId, and io: `listRelationships(treeId)`, `deleteRelationship(id)`, `deleteMember(id)`.
   - Order: delete the relations touching an id in memberIdsToDelete first (memberId OR relatedId in the set), then delete the members one by one.
   - Member ids are deduped in appearance order (extra defence even though the plan is already distinct).
   - Honest per entry: one failure is recorded and the next entry continues; it never throws.
   - `UndoExecuteReport`: `invalidInput: boolean`, `deletedMemberIds: string[]`, `removedRelationIds: string[]`, `failedMembers: {id, error}[]`, `failedRelations: {id, error}[]`. A bad plan shape = a report with invalidInput true without throw.
   - Relations that do not touch an import-created member are NOT touched.
2. UI wiring in `src/components/FamilyTree/controls/ImportControls.tsx`:
   - Before `applyImportPlan`: capture `existingIds` via `adapter.listMembers(treeId)` (a pre-import snapshot).
   - After a successful import: build the plan via `buildUndoPlan({ report: applyReport, existingIds })`, keep it in state; show the undo button in the summary panel ONLY when `plan.safe` and there is work (memberIdsToDelete.length > 0 OR relationCountToReverse > 0).
   - Undo click: call `executeUndoPlan` with the adapter io (`listRelationships`, `deleteRelationship`, `deleteMember`), then `fetchMembers(treeId)` to refresh. While running the button is disabled (anti double click). On completion: show a summary of the members and relations deleted; when there is a per-entry failure OR the executor throws the invalid condition, show an honest failure message, NOT silence.
   - Plan not safe: do NOT show the button, show a conflict message with the conflict count.
   - A new import resets the previous undo state.
   - Without changing the citation phase behaviour and the existing error messages.
3. i18n `src/lib/i18n/locales/id/common.json` + `en/common.json`, sub-key `import.undo`: `button`, `busy`, `done` ({{members}} {{relations}} interpolation), `unsafe` ({{count}}), `failed`. Indonesian and English equal in meaning, without em dash.

## AC (gate QA)
1. `vitest` dedicated passing: the `executeUndoPlan` unit tests, at least 8 cases (happy path with relations before members verified through the io call order, id dedupe, a bad plan shape gives invalidInput without throw, one member failure continues to the next, one relation failure continues, unrelated relations untouched, an empty plan without work, a relation touching a member whose delete failed is still removed and reported).
2. The new component test `ImportControls.undo-wiring.test.tsx`, at least 6 cases (the undo button shows after a successful import, clicking undo calls io with the right ids and shows the summary, a double click is blocked while running, a conflict plan shows no button and shows the unsafe message, an import without work shows no button, a new import resets the previous undo). All lib modules mocked, following the existing citation test file pattern.
3. `npm run build` rc 0, `npx tsc --noEmit` 0, `npm run lint` 0 errors in new/changed files (pre-existing warnings in other files count as inherited).
4. Diff scope EXACTLY: new module + new unit test + new component test + ImportControls.tsx + two i18n files. No lockfile change, no other files.
5. PURE CORE: NO billing/premium/paywall/subscription code.
6. Em dash 0 in every new/changed file and commit message.
7. Granular commits + push per commit to the origin branch `improve/stg-v377-import-undo-wiring` (pushing every commit is MANDATORY, do not pile work up in the working tree).

## Non-goals
- A countdown window, a policy where dependent actions close the undo, a two-session race (Sena draft v378, a separate item).
- Multi-level undo, selective undo per record, redo.
- Changes to the v373/v375/v376 semantics.

## Style reference
Commit messages and code follow the v376 pattern (technical Indonesian, without em dash, without overclaiming).