// i18n display for genealogy event dates (v271 phase i, add-only).
//
// Reference sources for the GEDCOM 7 date specification:
//   https://gedcom.io/
//   https://gedcom.io/specifications/
//
// The loose-precision ABT/BEF/AFT qualifiers verified here live in this repo:
// parser src/lib/gedcom/parseEventDate.ts accepts ABT/ABOUT/BEF/BEFORE/
// AFT/AFTER and maps them to dateKind ABOUT/BEFORE/AFTER, while
// formatter src/lib/gedcom/formatGedcomDate.ts maps them back to
// ABT/BEF/AFT-prefixed payloads. This module only turns the parser
// result into display text, without touching either of those files.
//
// Prefix mapping per locale (phase i):
//   ABOUT  : id "sekitar X" | en "about X"
//   BEFORE : id "sebelum X" | en "before X"
//   AFTER  : id "sesudah X" | en "after X"
//   EXACT  : no prefix, pattern consistent with the existing formatGedcomDate
//            (day, three-letter month, year; precision preserved).
//
// RANGE is out of scope for phase i: dateKind RANGE returns null. Contract
// string | null: null means the caller handles its display fallback
// (the same null pattern is used by formatGedcomDate.ts).
// i18n of month names is out of scope for phase i; month names stay three letters
// GEDCOM as in the existing formatter.
//
// An unknown locale at runtime falls back to 'en'.
//
// Pure functions: the only import is a type from parseEventDate,
// with no I/O, no system clock, no state.

import type { ParsedEventDate } from './parseEventDate'

/** ABOUT qualifier prefix per locale, lowercase per the v271 contract. */
const PREFIX_ABOUT: Record<'id' | 'en', string> = {
  id: 'sekitar',
  en: 'about',
}

/** BEFORE qualifier prefix per locale. */
const PREFIX_BEFORE: Record<'id' | 'en', string> = {
  id: 'sebelum',
  en: 'before',
}

/** AFTER qualifier prefix per locale. */
const PREFIX_AFTER: Record<'id' | 'en', string> = {
  id: 'sesudah',
  en: 'after',
}

/**
 * Three-letter GEDCOM 7 month names, consistent with MONTH_NAMES in the
 * existing formatGedcomDate.ts; index 0 is empty because months start at 1.
 */
const MONTH_NAMES: readonly string[] = [
  '', 'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
]

/**
 * Defensive date component validation, aligned with isValidComponents in
 * formatGedcomDate.ts: the parser already guarantees this range, but the
 * display formatter still rejects impossible components so it never produces
 * malformed display text.
 */
function formatExactParts(year: number, month?: number, day?: number): string | null {
  if (!Number.isInteger(year) || year < 1) return null
  if (month !== undefined && (!Number.isInteger(month) || month < 1 || month > 12)) return null
  if (day !== undefined && (!Number.isInteger(day) || day < 1 || day > 31)) return null
  if (day !== undefined && month !== undefined) return `${day} ${MONTH_NAMES[month]} ${year}`
  if (month !== undefined) return `${MONTH_NAMES[month]} ${year}`
  return String(year)
}

/**
 * Formats a parseEventDate result into display text for the 'id' or 'en'
 * locale. Never throws: invalid input, unknown dateKind, invalid components,
 * ABOUT without components (parse-failure result
 * parser), nor does RANGE: it returns null and the caller handles the fallback.
 */
export function displayEventDate(parsed: ParsedEventDate, locale: 'id' | 'en'): string | null {
  if (parsed === null || typeof parsed !== 'object') return null
  const loc: 'id' | 'en' = locale === 'id' ? 'id' : 'en'

  switch (parsed.dateKind) {
    case 'EXACT':
      return formatExactParts(parsed.year, parsed.month, parsed.day)

    case 'ABOUT': {
      if (parsed.year === undefined) return null
      const value = formatExactParts(parsed.year, parsed.month, parsed.day)
      return value === null ? null : `${PREFIX_ABOUT[loc]} ${value}`
    }

    case 'BEFORE': {
      const value = formatExactParts(parsed.year, parsed.month, parsed.day)
      return value === null ? null : `${PREFIX_BEFORE[loc]} ${value}`
    }

    case 'AFTER': {
      const value = formatExactParts(parsed.year, parsed.month, parsed.day)
      return value === null ? null : `${PREFIX_AFTER[loc]} ${value}`
    }

    case 'RANGE':
      // Out of scope for phase i (header note): null is handled by the caller.
      return null

    default:
      return null
  }
}
