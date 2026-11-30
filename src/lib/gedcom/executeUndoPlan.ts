// Stemmagraph v377: executor for the import undo plan (executeUndoPlan).
//
// Basis: the UndoPlan from buildUndoPlan (v376) defines what must be
// reversed: memberIdsToDelete (internal ids created by the import) and
// relationCountToReverse. This module is the wiring layer that performs
// the actual reversal through an injected io (applyImportPlan pattern:
// no server/ imports, no system Date, never throws).
//
// Contract:
//   - executeUndoPlan(plan, treeId, io): the plan is validated at the shape
//     level (object with a memberIdsToDelete array); io provides
//     listRelationships(treeId), deleteRelationship(id), deleteMember(id).
//   - Order: first delete relations that touch an id in memberIdsToDelete
//     (memberId OR relatedId in the set), then delete members one by
//     one. Relations that do not touch an import-created member are untouched.
//   - Member ids are de-duplicated in order of first appearance as extra
//     defence even though the plan
//     from buildUndoPlan are already distinct.
//   - Honest per entry: a single entry failure is recorded in failedRelations
//     or failedMembers and execution continues to the next entry; never throws.
//   - A malformed plan or io yields an invalidInput report, without throwing.
//   - A listRelationships failure also does not throw: it is recorded in
//     failedRelations with a phase marker, and invalidInput is true.

/** Minimal relation shape the executor needs; matches the real adapter shape. */
export interface UndoRelation {
  id: string
  memberId: string
  relatedId: string
}

/** io required by executeUndoPlan; the wiring layer injects the adapter. */
export interface UndoExecuteIO {
  listRelationships: (treeId: string) => Promise<unknown>
  deleteRelationship: (id: string) => Promise<void>
  deleteMember: (id: string) => Promise<void>
}

/** Honest report of the undo execution; never throws. */
export interface UndoExecuteReport {
  /** True when the plan/io shape is malformed or the relation list is unreadable. */
  invalidInput: boolean
  /** Member ids successfully deleted, in execution order. */
  deletedMemberIds: string[]
  /** Relation ids successfully deleted, in execution order. */
  removedRelationIds: string[]
  /** Members that failed to delete, with their error message. */
  failedMembers: { id: string; error: string }[]
  /** Relations that failed to delete, with their error message. */
  failedRelations: { id: string; error: string }[]
}

/** True when v is a plain object (not null/array). */
function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Honest error message from any thrown value, without assuming a type. */
function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

/** Empty invalid-input report; fresh arrays so the caller cannot mutate shared state. */
function invalidReport(): UndoExecuteReport {
  return {
    invalidInput: true,
    deletedMemberIds: [],
    removedRelationIds: [],
    failedMembers: [],
    failedRelations: [],
  }
}

/**
 * Executes the UndoPlan through injected io. Never throws:
 * a bad shape yields an invalidInput report, per-entry io failures are
 * recorded and execution continues (the honest-per-entry spirit of applyImportPlan).
 */
export async function executeUndoPlan(
  plan: unknown,
  treeId: string,
  io: unknown,
): Promise<UndoExecuteReport> {
  // Shape validation: plan is an object with a memberIdsToDelete array,
  // treeId is a string, and io has all three functions. If any is missing or
  // has the wrong type -> invalidInput report, no throw.
  if (!isPlainObject(plan) || !Array.isArray(plan.memberIdsToDelete)) {
    return invalidReport()
  }
  if (typeof treeId !== 'string' || treeId.length === 0) return invalidReport()
  if (!isPlainObject(io)) return invalidReport()
  if (
    typeof io.listRelationships !== 'function' ||
    typeof io.deleteRelationship !== 'function' ||
    typeof io.deleteMember !== 'function'
  ) {
    return invalidReport()
  }

  // Dedupe member ids in first-appearance order; non-string or empty entries
  // are skipped without throwing (extra defense on top of the v376 distinct plan).
  const deleteSet = new Set<string>()
  const memberIds: string[] = []
  for (const id of plan.memberIdsToDelete) {
    if (typeof id === 'string' && id.length > 0 && !deleteSet.has(id)) {
      deleteSet.add(id)
      memberIds.push(id)
    }
  }

  const report: UndoExecuteReport = {
    invalidInput: false,
    deletedMemberIds: [],
    removedRelationIds: [],
    failedMembers: [],
    failedRelations: [],
  }

  // Phase 0: read the tree's relation list. A failure here blocks the
  // relation phase (ids cannot be identified), so the whole undo is reported
  // invalid
  // without touching members: it is safer to stop honestly than to leave
  // relations dangling on already-deleted members.
  let relations: unknown
  try {
    relations = await io.listRelationships(treeId)
  } catch (error) {
    return {
      invalidInput: true,
      deletedMemberIds: [],
      removedRelationIds: [],
      failedMembers: [],
      failedRelations: [
        { id: '', error: `listRelationships: ${errorMessage(error)}` },
      ],
    }
  }
  if (!Array.isArray(relations)) return invalidReport()

  // Phase 1: first delete relations that touch an import-created member
  // (memberId OR relatedId in the set). Odd-shaped entries are skipped.
  for (const rel of relations) {
    if (!isPlainObject(rel)) continue
    const id = rel.id
    const memberId = rel.memberId
    const relatedId = rel.relatedId
    if (
      typeof id !== 'string' ||
      typeof memberId !== 'string' ||
      typeof relatedId !== 'string'
    ) {
      continue
    }
    if (!deleteSet.has(memberId) && !deleteSet.has(relatedId)) continue
    try {
      await io.deleteRelationship(id)
      report.removedRelationIds.push(id)
    } catch (error) {
      report.failedRelations.push({ id, error: errorMessage(error) })
    }
  }

  // Phase 2: delete members one by one, honest per entry.
  for (const id of memberIds) {
    try {
      await io.deleteMember(id)
      report.deletedMemberIds.push(id)
    } catch (error) {
      report.failedMembers.push({ id, error: errorMessage(error) })
    }
  }

  return report
}
