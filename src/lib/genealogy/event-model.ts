import type { CalendarSystem } from './calendar-system'
import type { GenealogicalDate } from './genealogical-date'

/**
 * Core genealogical event types, following GEDCOM 5.5.1/7 codes:
 * BIRT (birth), DEAT (death), MARR (marriage).
 */
export const EVENT_TYPES = ['BIRT', 'DEAT', 'MARR'] as const

export type EventType = (typeof EVENT_TYPES)[number]

/**
 * A single genealogical event with full GEDCOM 7 calendar support.
 *
 * @deprecated This is the older shape (structured CalendarDate `date`,
 * `calendar` property). The canonical module is now
 * src/lib/genealogy/genealogical-event.ts (verbatim string date,
 * calendarSystem property, id + kind required) and that is what
 * src/types/family.ts and grounding-context.ts use. The definition here
 * is kept only while schema-wiring.ts/kinship.ts still use it.
 */
export interface GenealogicalEvent {
  type: EventType
  /** Structured date from the text parser (modifier/quality/year/phrase). */
  date: GenealogicalDate | null
  /** Event place as-is, NOT split into city/province/country.
   * Keep it verbatim for a lossless GEDCOM round-trip.
   */
  place: string | null
  /**
   * Calendar system (GREGORIAN, JULIAN, FRENCH_R, HEBREW, DUAL).
   * Optional: neither builder in this module (makeEvent, rowToEvent)
   * sets it, and no consumer reads it; the standard value
   * lives in the canonical module genealogical-event.ts (calendarSystem).
   */
  calendar?: CalendarSystem
  /** Dual date for double dating (such as Julian/Gregorian dual). */
  dualDate?: GenealogicalDate | null
}

export function isEventType(value: unknown): value is EventType {
  return (
    typeof value === 'string' &&
    (EVENT_TYPES as readonly string[]).includes(value)
  )
}

/**
 * GenealogicalEvent builder with type validation.
 *
 * Error-handling decision: throw an Error when type is outside EVENT_TYPES
 * (rather than returning an error union). The reason: a wrong type means a
 * call-site bug, not an ordinary data condition; failing fast is clearer than
 * forcing every caller to handle an error result.
 *
 * @param type  event code, must be one of EVENT_TYPES (case-sensitive)
 * @param date  date from parseGenealogicalDate; null/undefined allowed
 * @param place verbatim place text; null/undefined allowed
 */
export function makeEvent(
  type: string,
  date: GenealogicalDate | null = null,
  place: string | null = null,
): GenealogicalEvent {
  if (!isEventType(type)) {
    throw new Error(
      `unknown event type: "${type}". Use one of: ${EVENT_TYPES.join(', ')}`,
    )
  }
  return { type, date, place }
}
