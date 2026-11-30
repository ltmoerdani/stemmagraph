// Stemmagraph v376: post-import reversal plan (import undo plan).
//
// Basis: the two-phase applyImportPlan (S1F6-B) produces an ImportApplyReport
// that is honest per entry; createdMembers carries the real internal ids from io.
// An import of the wrong file must be reverted to the pre-import state
// WITHOUT touching old data. A safe undo only reverses what was CREATED
// by the last import: members whose internal ids appear in createdMembers
// and never existed in the tree before the import (existingIds), plus
// relations recorded as successfully created.
//
// Core rules:
//   1. memberIdsToDelete: createdMembers ids that are not members of
//      existingIds, distinct, with first-appearance order preserved.
//      An id already in existingIds is an existing-tree conflict:
//      undo MUST NOT touch it, it is recorded in conflicts.
//   2. relationCountToReverse: createdRelations as-is (aggregate
//      number; the wiring layer reverses the real relations one by one).
//      A non-finite value counts as 0 without throwing.
//   3. duplicateXrefs, failedMembers, skippedRelations, failedRelations,
//      memberWarnings does not change the plan: not import work that was
//      successfully reversed, only a trace of failures/warnings.
//   4. Pure module: no DB, no system Date, no IO, no
//      server/ imports, never throws. A malformed payload-level shape
//      yields an empty invalid-input plan without throwing; bad entries
//      are skipped per entry (the honest-per-entry spirit of applyImportPlan).
//
// Non-goal: no real deletion execution (the wiring layer injects
// io, the applyImportPlan pattern); no multi-step undo (only the last
// import); no touching of the v373/v375 semantics.

import type { ImportApplyReport } from './applyImportPlan'

/** Reversal plan for one last import, ready to be executed by the wiring layer. */
export interface UndoPlan {
  /** Internal ids from the last import, distinct, in order of appearance. */
  memberIdsToDelete: string[]
  /** Number of relations created by the import; reversed by the wiring layer. */
  relationCountToReverse: number
  /** True only when no createdMembers id is in existingIds. */
  safe: boolean
  /** Ids colliding with the existing tree; undo must not touch them. */
  conflicts: { id: string; detail: string }[]
}

/** Payload builder: the real applyImportPlan report + pre-import tree ids. */
export interface UndoPlanPayload {
  report: ImportApplyReport
  existingIds: string[]
}

/** Empty invalid-input plan; fresh arrays so the caller cannot mutate shared state. */
function emptyPlan(): UndoPlan {
  return {
    memberIdsToDelete: [],
    relationCountToReverse: 0,
    safe: false,
    conflicts: [{ id: '', detail: 'invalid-input' }],
  }
}

/** True when v is a plain object (not null/array). */
function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/**
 * Builds the undo plan from the last import report. Never throws: a
 * malformed shape yields an empty invalid-input plan, bad entries
 * are skipped per entry.
 */
export function buildUndoPlan(payload: unknown): UndoPlan {
  // Payload shape validation: report object, existingIds array,
  // createdMembers array. If either is missing or mistyped -> empty plan.
  if (!isPlainObject(payload)) return emptyPlan()
  const report = payload.report
  const existingIds = payload.existingIds
  if (!isPlainObject(report)) return emptyPlan()
  if (!Array.isArray(existingIds)) return emptyPlan()
  if (!Array.isArray(report.createdMembers)) return emptyPlan()

  // createdRelations aggregate: a finite number is used as-is; otherwise
  // it counts as 0 without throwing (a partially bad shape in one field does not
  // invalidate the rest of the plan).
  const relationCount =
    typeof report.createdRelations === 'number' && Number.isFinite(report.createdRelations)
      ? report.createdRelations
      : 0

  // Existing id map for O(1) membership checks; non-string entries are skipped.
  const existing = new Set<string>()
  for (const id of existingIds) {
    if (typeof id === 'string') existing.add(id)
  }

  const memberIdsToDelete: string[] = []
  const conflicts: UndoPlan['conflicts'] = []
  const seen = new Set<string>()

  // Single pass: valid distinct ids; existing members go into conflicts,
  // new ids enter the delete list, both in first-appearance order.
  for (const entry of report.createdMembers) {
    if (!isPlainObject(entry)) continue
    const id = entry.id
    if (typeof id !== 'string') continue
    if (seen.has(id)) continue
    seen.add(id)
    if (existing.has(id)) {
      conflicts.push({ id, detail: 'conflict existing-tree: id already existed before the import' })
    } else {
      memberIdsToDelete.push(id)
    }
  }

  return {
    memberIdsToDelete,
    relationCountToReverse: relationCount,
    safe: conflicts.length === 0,
    conflicts,
  }
}
