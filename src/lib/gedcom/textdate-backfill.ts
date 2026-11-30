// Bridges the legacy text date parser (v145-i) to the PartialDate backfill
// columns (v145-ii, ADR 0011 phase 2). Pure module: no imports from server/,
// store, or external dependencies.
//
// Flow: legacy text -> parseTextDate (S1F2-A, v145-i style, result
// GenealogicalDate) -> genealogicalDateToPartialDateColumns -> PartialDate
// columns ready for a Prisma create by the backfill script.
//
// Mapping of the GenealogicalDate modifier to the PartialDate dateKind:
//   exact      -> EXACT   (year to yearStart)
//   calculated -> ABOUT   (year to yearStart)
//   estimated  -> ABOUT   (year to yearStart)
//   about      -> ABOUT   (year to yearStart when present)
//   from       -> AFTER   (year to yearStart)
//   to         -> BEFORE  (year to yearStart)
//   range      -> RANGE   (year to yearStart, year2 to yearEnd)
//   about without a year (unparseable phrase) -> ABOUT, all numeric columns null.
//
// originalDateString keeps the verified text: the original phrase when present,
// otherwise the formatHuman(g) result.
//
// An empty/null/whitespace slot or a null parser result goes into skips with
// reason 'empty-source' (the only non-action reason in the BackfillSkip
// contract; this module never invents a date).

import type { GenealogicalDate } from '../genealogy/genealogical-date'
import { formatHuman } from '../genealogy/genealogical-date'
import { parseTextDate } from '../genealogy/textdate-parser'
import type {
  BackfillMemberInput,
  BackfillPlan,
  PartialDateColumns,
} from './backfillPlan'

/**
 * Converts a GenealogicalDate from the v145-i parser into PartialDate columns.
 * Pure: does not modify the input, has no side effects.
 */
export function genealogicalDateToPartialDateColumns(
  g: GenealogicalDate,
): PartialDateColumns {
  const originalDateString = g.phrase ?? formatHuman(g)

  const emptyNumeric = {
    monthStart: null,
    dayStart: null,
    monthEnd: null,
    dayEnd: null,
  } as const

  switch (g.modifier) {
    case 'exact':
      return {
        dateKind: 'EXACT',
        yearStart: g.year ?? null,
        ...emptyNumeric,
        yearEnd: null,
        originalDateString,
      }
    case 'calculated':
    case 'estimated':
    case 'about':
      return {
        dateKind: 'ABOUT',
        yearStart: g.year ?? null,
        ...emptyNumeric,
        yearEnd: null,
        originalDateString,
      }
    case 'from':
      return {
        dateKind: 'AFTER',
        yearStart: g.year ?? null,
        ...emptyNumeric,
        yearEnd: null,
        originalDateString,
      }
    case 'to':
      return {
        dateKind: 'BEFORE',
        yearStart: g.year ?? null,
        ...emptyNumeric,
        yearEnd: null,
        originalDateString,
      }
    case 'range':
      return {
        dateKind: 'RANGE',
        yearStart: g.year ?? null,
        ...emptyNumeric,
        yearEnd: g.year2 ?? null,
        originalDateString,
      }
  }
}

/**
 * Backfill planner powered by the v145-i parser: parses each legacy date slot
 * then delegates conversion to genealogicalDateToPartialDateColumns.
 * An empty/null/whitespace slot or a failed parse (null parser) goes into skips,
 * not actions; result order is deterministic and follows input order.
 */
export function buildTextDateBackfillPlan(
  members: BackfillMemberInput[],
): BackfillPlan {
  const actions: BackfillPlan['actions'] = []
  const skips: BackfillPlan['skips'] = []

  for (const member of members) {
    const slots = [
      { eventType: 'BIRTH' as const, source: member.birthDate },
      { eventType: 'DEATH' as const, source: member.deathDate },
    ]

    for (const slot of slots) {
      if (slot.source === null || slot.source.trim().length === 0) {
        skips.push({
          memberId: member.id,
          memberName: member.name,
          eventType: slot.eventType,
          reason: 'empty-source',
        })
        continue
      }

      const parsed = parseTextDate(slot.source)
      if (parsed === null) {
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
        date: genealogicalDateToPartialDateColumns(parsed),
      })
    }
  }

  return { actions, skips }
}
