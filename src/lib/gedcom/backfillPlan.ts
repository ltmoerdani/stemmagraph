// Genealogy date backfill planner, pure with no DB (ADR 0011 phase 2,
// S1F2-B, continuation of the S1F2-A parser).
//
// The script scripts/backfill-genealogy.ts reads FamilyMember and LifeEvent
// through PrismaClient, then hands the decision to this module: which members
// need a new BIRTH/DEATH LifeEvent, what their date parse result is, and
// which PartialDate columns must be created. This module does NOT touch the
// database, files, or the environment, so it is safe to re-run and easy to
// test (full idempotency lives in the script: add-only, skip what exists).
//
// Planning rules per member, for the BIRTH slot (source: birthDate) and the
// DEATH slot (source: deathDate):
//   1. The member already has a LifeEvent with the relevant eventType -> skip
//      'already-exists' (this is the idempotency key across runs).
//   2. Source text empty/null/whitespace -> skip 'empty-source' (there is
//      nothing to backfill; never invent a date).
//   3. Otherwise -> one action with the parseEventDate result (S1F2-A);
//      originalDateString is guaranteed verbatim, and a failed parse still
//      yields an action with dateKind ABOUT and no components (the parser
//      does not throw).

import { parseEventDate, type ParsedEventDate } from './parseEventDate'

/** eventType created by phase 2 of the backfill. */
export const BACKFILL_EVENT_TYPES = ['BIRTH', 'DEATH'] as const

export type BackfillEventType = (typeof BACKFILL_EVENT_TYPES)[number]

/** Minimum member data required by the planner. */
export interface BackfillMemberInput {
  id: string
  treeId: string
  name: string
  /** Legacy birth date text; an empty string is allowed. */
  birthDate: string
  /** Legacy death date text; null when not recorded. */
  deathDate: string | null
  /** eventTypes already present for this member; from the LifeEvent table. */
  existingEventTypes?: readonly string[]
}

/** One write action: one PartialDate + one LifeEvent. */
export interface BackfillAction {
  memberId: string
  treeId: string
  memberName: string
  eventType: BackfillEventType
  /** PartialDate columns ready for a Prisma create; originalDateString verbatim. */
  date: PartialDateColumns
}

/** One slot that was not written, along with its reason. */
export interface BackfillSkip {
  memberId: string
  memberName: string
  eventType: BackfillEventType
  reason: 'already-exists' | 'empty-source'
}

/** Planning result; the script writes actions, skips are for reporting only. */
export interface BackfillPlan {
  actions: BackfillAction[]
  skips: BackfillSkip[]
}

/** PartialDate columns resulting from ParsedEventDate conversion (Prisma create input). */
export interface PartialDateColumns {
  dateKind: string
  yearStart: number | null
  monthStart: number | null
  dayStart: number | null
  yearEnd: number | null
  monthEnd: number | null
  dayEnd: number | null
  originalDateString: string
}

function colsFromComponents(components: {
  year?: number
  month?: number
  day?: number
}): Pick<PartialDateColumns, 'yearStart' | 'monthStart' | 'dayStart'> {
  return {
    yearStart: components.year ?? null,
    monthStart: components.month ?? null,
    dayStart: components.day ?? null,
  }
}

/**
 * Converts a parseEventDate result into phase 2 PartialDate columns.
 * RANGE maps from -> *Start columns and to -> *End columns; other kinds only
 * fill the *Start columns (year is required except about ABOUT with no
 * components). originalDateString is passed through verbatim, never trimmed
 * or tidied.
 */
export function toPartialDateColumns(date: ParsedEventDate): PartialDateColumns {
  const base: PartialDateColumns = {
    dateKind: date.dateKind,
    yearStart: null,
    monthStart: null,
    dayStart: null,
    yearEnd: null,
    monthEnd: null,
    dayEnd: null,
    originalDateString: date.originalDateString,
  }

  if (date.dateKind === 'RANGE') {
    return {
      ...base,
      ...colsFromComponents(date.from),
      yearEnd: date.to.year ?? null,
      monthEnd: date.to.month ?? null,
      dayEnd: date.to.day ?? null,
    }
  }

  // EXACT/ABOUT/BEFORE/AFTER use the top-level components.
  return { ...base, ...colsFromComponents(date) }
}

/**
 * Builds the backfill plan from a list of members. Pure: no DB, no I/O,
 * deterministic for the same input.
 */
export function buildBackfillPlan(members: readonly BackfillMemberInput[]): BackfillPlan {
  const actions: BackfillAction[] = []
  const skips: BackfillSkip[] = []

  for (const member of members) {
    const existing = new Set(member.existingEventTypes ?? [])
    const slots: Array<{ eventType: BackfillEventType; source: string | null }> = [
      { eventType: 'BIRTH', source: member.birthDate },
      { eventType: 'DEATH', source: member.deathDate },
    ]

    for (const slot of slots) {
      if (existing.has(slot.eventType)) {
        skips.push({
          memberId: member.id,
          memberName: member.name,
          eventType: slot.eventType,
          reason: 'already-exists',
        })
        continue
      }

      const source = slot.source ?? ''
      if (source.trim().length === 0) {
        skips.push({
          memberId: member.id,
          memberName: member.name,
          eventType: slot.eventType,
          reason: 'empty-source',
        })
        continue
      }

      actions.push({
        memberId: member.id,
        treeId: member.treeId,
        memberName: member.name,
        eventType: slot.eventType,
        date: toPartialDateColumns(parseEventDate(source)),
      })
    }
  }

  return { actions, skips }
}
