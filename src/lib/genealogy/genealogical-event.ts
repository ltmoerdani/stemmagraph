import type { CalendarSystem } from './calendar-system'

/**
 * GenealogicalEvent entity, v419 phase 2 shape (AC1).
 *
 * Module split note: the names GenealogicalEvent and makeEvent are already
 * taken in src/lib/genealogy/event-model.ts with the older shape
 * (positional signature, structured CalendarDate date) and are still used by
 * schema-wiring.ts and kinship.ts. This module stands on its own so existing
 * usage does not change.
 *
 * AC2 fallback: the CalendarSystem union is already defined in calendar-system.ts
 * (GREGORIAN, JULIAN, FRENCH_R, HEBREW, DUAL). FRENCH_R is the French Revolutionary
 * calendar, so the minimum AC2 coverage is met. The definition is not
 * duplicated, only re-exported.
 */
export type { CalendarSystem } from './calendar-system'

/** Supported GEDCOM event-kind codes for the v419 entity. */
export const EVENT_KINDS = ['BIRT', 'DEAT', 'MARR'] as const

export type EventKind = (typeof EVENT_KINDS)[number]

/** Genealogical event entity: id required, verbatim date, calendarSystem required. */
export interface GenealogicalEvent {
  /** Unique event identity, required. */
  id: string
  /** Event kind: BIRT (birth), DEAT (death), MARR (marriage). */
  kind: EventKind
  /** Date as given by the source, not normalized. */
  date: string
  /** Verbatim event place, not split into city/province/country. */
  place?: string
  /** Calendar system of this date. */
  calendarSystem: CalendarSystem
  /** Genealogical dual date format (e.g. Julian vs Gregorian), optional. */
  dualDate?: string
}

export function isEventKind(value: unknown): value is EventKind {
  return (
    typeof value === 'string' &&
    (EVENT_KINDS as readonly string[]).includes(value)
  )
}

/** makeEvent builder input; calendarSystem defaults to GREGORIAN when empty. */
export interface MakeEventInput {
  id: string
  kind: string
  date: string
  place?: string
  calendarSystem?: CalendarSystem
  dualDate?: string
}

/**
 * GenealogicalEvent builder with fail-fast validation (AC3).
 *
 * Error-handling decision: throw an Error with a clear message when id,
 * kind, or date does not qualify. Corrupt event data should fail at the
 * creation point rather than be allowed to flow into storage.
 *
 * @throws Error when id is empty/whitespace, kind is empty or outside
 * EVENT_KINDS (case-sensitive), or date is empty/whitespace.
 */
export function makeEvent(input: MakeEventInput): GenealogicalEvent {
  const id = input.id?.trim() ?? ''
  if (id === '') {
    throw new Error('event id is required and must not be empty.')
  }

  const kind = input.kind?.trim() ?? ''
  if (kind === '') {
    throw new Error('event kind is required. Use one of: ' + EVENT_KINDS.join(', ') + '.')
  }
  if (!isEventKind(kind)) {
    throw new Error('unknown event kind: "' + input.kind + '". Use one of: ' + EVENT_KINDS.join(', ') + '.')
  }

  const date = input.date?.trim() ?? ''
  if (date === '') {
    throw new Error('event date is required (verbatim string, must not be empty).')
  }

  return {
    id,
    kind,
    date,
    place: input.place,
    calendarSystem: input.calendarSystem ?? 'GREGORIAN',
    dualDate: input.dualDate,
  }
}
