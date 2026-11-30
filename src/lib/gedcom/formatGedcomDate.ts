// Pure formatter: ParsedEventDate -> GEDCOM 7 DateValue payload (S1F4-A).
//
// Principle: "the stored precision is never sharper than the source"
// (ADR 0011 decision 1): the precision of the parseEventDate result is preserved
// exactly as the source. Year only stays year only, month+year
// stays dayless, and BET..AND ranges keep the precision of each
// side. The formatter never adds a component absent from the
// parser result and never invents precision from text that does not
// exist in the source.
//
// Mapping (valid payloads for the DATE tag in GEDCOM 7 export):
//   EXACT  : "12 MAR 1945" | "MAR 1945" | "1945" (per the components present)
//   ABOUT  : "ABT " + the equivalent exact value
//   BEFORE : "BEF " + the equivalent exact value
//   AFTER  : "AFT " + the equivalent exact value
//   RANGE  : "BET <from> AND <to>" (each side keeps its precision)
//
// Parser results that do not represent a valid date (ABOUT without components,
// a failed parseEventDate parse) return null so the caller
// can fall back to the raw string.
//
// Pure functions: the only import is a type from parseEventDate,
// with no I/O, no process.env, no state.

import type {
  EventDateComponents,
  ParsedEventDate,
} from './parseEventDate'
import type { ParsedEventDateExt } from './parseEventDateExt'

/**
 * GEDCOM 7 DateExact short month names (three uppercase English letters),
 * indexed 1..12; index 0 is intentionally empty because months start at 1.
 */
const MONTH_NAMES: readonly string[] = [
  '', 'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
]

/**
 * Defensive date component validation. The parser already guarantees this range,
 * but the formatter still rejects impossible components so it never
 * produces a malformed GEDCOM payload (e.g. month 13).
 */
function isValidComponents(c: EventDateComponents): boolean {
  if (!Number.isInteger(c.year) || c.year < 1) return false
  if (c.month !== undefined && (c.month < 1 || c.month > 12)) return false
  if (c.day !== undefined && (c.day < 1 || c.day > 31)) return false
  return true
}

/**
 * Formats one date component following the precision available:
 * day+month+year, month+year, or year only. Components that are not
 * valid return null.
 */
function formatComponents(c: EventDateComponents): string | null {
  if (!isValidComponents(c)) return null
  if (c.day !== undefined && c.month !== undefined) {
    return `${c.day} ${MONTH_NAMES[c.month]} ${c.year}`
  }
  if (c.month !== undefined) {
    return `${MONTH_NAMES[c.month]} ${c.year}`
  }
  return String(c.year)
}

/**
 * Maps the parseEventDate result to a GEDCOM 7 DateValue payload.
 * Never throws: a null input, an unknown dateKind, or
 * invalid components return null.
 */
export function formatGedcomDateValue(parsed: ParsedEventDate): string | null {
  if (parsed === null || typeof parsed !== 'object') return null

  switch (parsed.dateKind) {
    case 'EXACT':
      return formatComponents({ year: parsed.year, month: parsed.month, day: parsed.day })

    case 'ABOUT': {
      if (parsed.year === undefined) return null
      const value = formatComponents({ year: parsed.year, month: parsed.month, day: parsed.day })
      return value === null ? null : `ABT ${value}`
    }

    case 'BEFORE': {
      const value = formatComponents({ year: parsed.year, month: parsed.month, day: parsed.day })
      return value === null ? null : `BEF ${value}`
    }

    case 'AFTER': {
      const value = formatComponents({ year: parsed.year, month: parsed.month, day: parsed.day })
      return value === null ? null : `AFT ${value}`
    }

    case 'RANGE': {
      const from = formatComponents(parsed.from)
      const to = formatComponents(parsed.to)
      if (from === null || to === null) return null
      return `BET ${from} AND ${to}`
    }

    default:
      return null
  }
}

/**
 * Formats one period side (FROM/TO) from components. A null side means
 * that side is absent and returns undefined, not an empty string.
 */
function formatPeriodSide(c: EventDateComponents | null): string | undefined {
  if (c === null) return undefined
  // formatComponents returns null for invalid components; that side is
  // treated as "absent" so the period falls back to FROM only.
  return formatComponents(c) ?? undefined
}

/**
 * Formats the extended parse result (ParsedEventDateExt) into a DateValue
 * payload for GEDCOM 7 (v459b). Same principle as formatGedcomDateValue: source
 * precision is preserved, the formatter never adds components.
 * Additional mapping:
 *   PERIOD   : "FROM x [TO y]" | "TO y" (an empty side is not written)
 *   PHRASE   : null at this level (the PHRASE substructure is the caller's job)
 *   CALENDAR : prefix + epoch + verbatim body, in its original shape.
 * Old parseEventDate results are delegated to formatGedcomDateValue.
 * Never throws; an invalid shape returns null.
 */
export function formatGedcomDateValueExt(parsed: ParsedEventDateExt): string | null {
  if (parsed === null || typeof parsed !== 'object') return null

  switch (parsed.dateKind) {
    case 'PERIOD': {
      const from = formatPeriodSide(parsed.from)
      const to = formatPeriodSide(parsed.to)
      if (from !== undefined && to !== undefined) return `FROM ${from} TO ${to}`
      if (from !== undefined) return `FROM ${from}`
      if (to !== undefined) return `TO ${to}`
      return null
    }

    case 'CALENDAR': {
      // Body and prefix are kept verbatim (including HEBREW months
      // that are not mapped in this phase) so the round trip stays identical.
      const epoch = parsed.epoch !== undefined ? ` ${parsed.epoch}` : ''
      return `${parsed.prefixVerbatim} ${parsed.body}${epoch}`
    }

    case 'PHRASE':
      // a phrase (INT) has no date components; its original payload is used
      // as-is, following the v459b raw exporter convention.
      return parsed.originalDateString

    default:
      return formatGedcomDateValue(parsed)
  }
}
