// Applying an import plan to a write adapter (S1F6-B).
//
// Second phase of the import chain after buildImportPlan (S1F6-A). The plan
// (member + relationship + skipped) is applied through io: a pair of write
// callbacks. This module's job is to record results honestly; policy
// (treeId, original id, generation, maritalStatus) stays with the wiring
// layer.
//
// Contract:
//   - Pure with respect to the environment: no DB, no env, no network, no
//     state left between calls (pure core).
//   - Never throws. Every createMember/createRelation call is wrapped in
//     try/catch; the error is recorded per entry (member xref or relation
//     pair) and execution continues to the next entry.
//   - Two phases: all members first (phase 1 builds the xref -> id map),
//     then all relations (phase 2). A relation is created only when BOTH
//     xrefs exist in the phase 1 map; otherwise it is skipped with reason
//     'unknown-xref', without throwing. A self loop (memberXref ===
//     relatedXref) is skipped with reason 'self-loop'.
//   - PlannedMember without xref is still created; the id is recorded in
//     createdMembers without a map key, with a 'no-xref' warning in
//     memberWarnings.
//   - Duplicate xref: the member is created once (first occurrence), later
//     duplicates get a 'duplicate-xref' warning and reuse the same id.
//
// Date representation note: CreateMemberInput declares
// birthDate/deathDate?: string while the plan carries ParsedEventDate.
// Values are formatted through formatGedcomDateValue with the
// originalDateString as fallback, so source precision is never lost
// (ADR 0011): only the representation changes, not the meaning.

import type { ImportPlan, PlannedMember, PlannedRelationship } from './importPlan'
import { formatGedcomDateValueExt } from './formatGedcomDate'
import { resolveInitialPrivacyStatus } from './living-privacy'
import type { ParsedEventDateExt } from './parseEventDateExt'

/** createMember input per the io contract (S1F6-B). */
export interface CreateMemberInput {
  name: string | undefined
  gender: 'male' | 'female' | 'other'
  /** SEX verbatim from GEDCOM (M/F/X/U or non-enum); undefined when the record has no SEX. */
  sexGed?: string | null
  birthDate?: string
  deathDate?: string
  birthPlace?: string
  /** Initial privacy status from RESN + living gate; the wiring layer may map it to the privacyStatus column. */
  privacyStatus?: 'shared' | 'private'
  /** RESN verbatim ADR 0014; undefined when the record has no RESN. */
  resnVerbatim?: string | null
  /** ASSO associations verbatim (v405); undefined when absent, the wiring adapter decides storage. */
  associations?: unknown[]
}

/** Honest report of the plan application; throwing never happens. */
export interface ImportApplyReport {
  createdMembers: { xref: string | undefined; id: string }[]
  duplicateXrefs: (string | undefined)[]
  failedMembers: { xref: string | undefined; error: string }[]
  createdRelations: number
  skippedRelations: { memberXref: string; relatedXref: string; reason: string }[]
  failedRelations: { memberXref: string; relatedXref: string; error: string }[]
  /** Per-member warnings ('duplicate-xref', 'no-xref'); not failures. */
  memberWarnings: { xref: string | undefined; warning: string }[]
}

/** io required by applyImportPlan; the wiring layer injects the real adapter. */
export interface ImportApplyIO {
  treeId: string
  createMember: (input: CreateMemberInput) => Promise<string>
  createRelation: (
    treeId: string,
    memberId: string,
    relatedId: string,
    type: 'spouse' | 'parent',
  ) => Promise<string | void>
}

/** Formats ParsedEventDateExt to a string; falls back to the original text when the formatter returns null. */
function dateString(parsed: ParsedEventDateExt | undefined): string | undefined {
  if (parsed === undefined) return undefined
  const formatted = formatGedcomDateValueExt(parsed)
  return formatted !== null ? formatted : parsed.originalDateString
}

/** createMember input shape derived from one PlannedMember; lossless. */
function memberInput(member: PlannedMember): CreateMemberInput {
  return {
    name: member.name,
    gender: member.gender,
    // SEX verbatim forwarded to createMember (v262).
    sexGed: member.sexGed,
    // RESN verbatim forwarded for ADR 0014 enforcement (v423 AC2).
    resnVerbatim: member.resnVerbatim,
    birthDate: dateString(member.birthDate),
    deathDate: dateString(member.deathDate),
    birthPlace: member.birthPlace,
    // v139 living safe default: living without RESN becomes private, an explicit value still wins.
    privacyStatus: resolveInitialPrivacyStatus({
      privacyStatus: member.privacyStatus,
      livingSuggested: member.livingSuggested,
    }),
    ...(member.associations !== undefined && member.associations.length > 0
      ? { associations: member.associations }
      : {}),
  }
}

/** Error text of any shape (Error, non-Error) without losing information. */
function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Applies the plan through io. Never throws: adapter errors are collected
 * in the report and execution continues. Adapter call order is guaranteed:
 * all members first, then all relations.
 */
export async function applyImportPlan(
  plan: ImportPlan,
  io: ImportApplyIO,
): Promise<ImportApplyReport> {
  const safeMembers: readonly PlannedMember[] = Array.isArray(plan?.members)
    ? plan.members
    : []
  const safeRelations: readonly PlannedRelationship[] = Array.isArray(
    plan?.relationships,
  )
    ? plan.relationships
    : []

  const createdMembers: ImportApplyReport['createdMembers'] = []
  const duplicateXrefs: (string | undefined)[] = []
  const failedMembers: ImportApplyReport['failedMembers'] = []
  const memberWarnings: ImportApplyReport['memberWarnings'] = []
  const ids = new Map<string, string>()

  // Phase 1: all members. Duplicate xrefs are created once; repeats get a
  // warning and are recorded in createdMembers using the first occurrence id.
  for (const member of safeMembers) {
    const xref = member.xref
    const existingId = xref !== undefined ? ids.get(xref) : undefined
    if (existingId !== undefined) {
      duplicateXrefs.push(xref)
      memberWarnings.push({ xref, warning: 'duplicate-xref' })
      createdMembers.push({ xref, id: existingId })
      continue
    }

    let id: string
    try {
      id = await io.createMember(memberInput(member))
    } catch (error) {
      failedMembers.push({ xref: member.xref, error: errorText(error) })
      continue
    }

    createdMembers.push({ xref: member.xref, id })
    if (member.xref !== undefined) {
      ids.set(member.xref, id)
    } else {
      memberWarnings.push({ xref: undefined, warning: 'no-xref' })
    }
  }

  // Phase 2: relations. Only when both xrefs were created successfully in phase 1.
  let createdRelations = 0
  const skippedRelations: ImportApplyReport['skippedRelations'] = []
  const failedRelations: ImportApplyReport['failedRelations'] = []

  for (const relation of safeRelations) {
    if (relation.memberXref === relation.relatedXref) {
      skippedRelations.push({
        memberXref: relation.memberXref,
        relatedXref: relation.relatedXref,
        reason: 'self-loop',
      })
      continue
    }

    const memberId = ids.get(relation.memberXref)
    const relatedId = ids.get(relation.relatedXref)
    if (memberId === undefined || relatedId === undefined) {
      skippedRelations.push({
        memberXref: relation.memberXref,
        relatedXref: relation.relatedXref,
        reason: 'unknown-xref',
      })
      continue
    }

    try {
      await io.createRelation(io.treeId, memberId, relatedId, relation.type)
      createdRelations += 1
    } catch (error) {
      failedRelations.push({
        memberXref: relation.memberXref,
        relatedXref: relation.relatedXref,
        error: errorText(error),
      })
    }
  }

  return {
    createdMembers,
    duplicateXrefs,
    failedMembers,
    createdRelations,
    skippedRelations,
    failedRelations,
    memberWarnings,
  }
}
