// Composite GEDCOM date parser for genealogy events (S1 phase 3 preparation,
// item parser-only). Input: the DATE string as written in the GEDCOM
// BIRT/DEAT/MARR tag, e.g. "12 JAN 1900", "ABT 1900", "BET 1900 AND 1910".
//
// Behaviour contract:
//   - Never throws an error. Input that fails to parse comes back as
//     dateKind ABOUT with no date components, with originalDateString intact.
//     A failed parse must not invent precision (e.g. dropping "BET" then
//     returning EXACT).
//   - Pure function: no side effects, no state, no imports at all.
//
// Recognized syntax (case-insensitive, whitespace folded):
//   EXACT : "<DAY> <MON> <YEAR>" | "<MON> <YEAR>" | "<YEAR>"
//   ABOUT : "ABT <DATE>" | "ABOUT <DATE>"
//   BEFORE: "BEF <DATE>" | "BEFORE <DATE>"
//   AFTER : "AFT <DATE>" | "AFTER <DATE>"
//   RANGE : "BET <DATE> AND <DATE>" (both sides must be valid)
//
// ISO 8601 calendar dates (S1F3-A) are accepted at the plain <DATE> position and
// after the ABT/ABOUT/BEF/BEFORE/AFT/AFTER keywords:
//   "YYYY-MM-DD" | "YYYY-MM" | "YYYY" (year only via the old YEAR rule).
// Forms with a time part ("1945-03-15T10:00:00"), month 13, an impossible
// day, or year 0 fail to parse and fall back to ABOUT without components;
// originalDateString stays intact, with no invented precision. RANGE (BET..AND)
// still accepts GEDCOM dates only in this phase.
//
// GEDCOM calendar escapes such as "@#DGREGORIAN@" are dropped during normalization.
// Day validity is checked against the Gregorian month length; an impossible
// date ("31 FEB 1900") counts as a failed parse, not a valid date.

/** Kind of the event date parse result. */
export type EventDateKind = 'EXACT' | 'ABOUT' | 'BEFORE' | 'AFTER' | 'RANGE'

/** Valid date components: year required, month/day optional. */
export interface EventDateComponents {
  year: number
  month?: number
  day?: number
}

interface ParsedEventDateBase {
  dateKind: EventDateKind
  /** Original input string, intact with no changes at all. */
  originalDateString: string
}

export interface ParsedEventDateExact extends ParsedEventDateBase {
  dateKind: 'EXACT'
  year: number
  month?: number
  day?: number
}

export interface ParsedEventDateAbout extends ParsedEventDateBase {
  dateKind: 'ABOUT'
  year?: number
  month?: number
  day?: number
}

export interface ParsedEventDateBefore extends ParsedEventDateBase {
  dateKind: 'BEFORE'
  year: number
  month?: number
  day?: number
}

export interface ParsedEventDateAfter extends ParsedEventDateBase {
  dateKind: 'AFTER'
  year: number
  month?: number
  day?: number
}

export interface ParsedEventDateRange extends ParsedEventDateBase {
  dateKind: 'RANGE'
  from: EventDateComponents
  to: EventDateComponents
}

export type ParsedEventDate =
  | ParsedEventDateExact
  | ParsedEventDateAbout
  | ParsedEventDateBefore
  | ParsedEventDateAfter
  | ParsedEventDateRange

/** GEDCOM 7.0.18 short month names (uppercase). */
const MONTHS: Readonly<Record<string, number>> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
  JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12,
}

const DAY_RE = /^\d{1,2}$/
const YEAR_RE = /^\d{1,4}$/

/** Full ISO 8601 calendar: "YYYY-MM-DD" (two-digit month and day). */
const ISO_YMD_RE = /^(\d{1,4})-(\d{2})-(\d{2})$/
/** ISO 8601 year-month: "YYYY-MM" (no day, never invent precision). */
const ISO_YM_RE = /^(\d{1,4})-(\d{2})$/

/** Gregorian leap year (proleptic rule; see the comment below). */
function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28
  if (month === 4 || month === 6 || month === 9 || month === 11) return 30
  return 31
}

/**
 * Light normalization: trim, collapse whitespace, strip calendar escapes
 * GEDCOM "@#DXxx@", uppercased (keywords and months are not case-sensitive).
 */
function normalize(raw: string): string {
  return raw
    .replace(/@#D[A-Z]+@/gi, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase()
}

/** Parses one date without keywords: "[DAY] [MON] YEAR". */
function parseExactTokens(normalized: string): EventDateComponents | null {
  const tokens = normalized.split(' ').filter((t) => t.length > 0)
  if (tokens.length < 1 || tokens.length > 3) return null

  const yearToken = tokens[tokens.length - 1]
  if (!YEAR_RE.test(yearToken)) return null
  const year = Number(yearToken)
  if (year < 1) return null

  let month: number | undefined
  let day: number | undefined

  if (tokens.length >= 2) {
    const monthToken = tokens[tokens.length - 2].slice(0, 3)
    month = MONTHS[monthToken]
    if (month === undefined) return null
  }

  if (tokens.length === 3) {
    if (!DAY_RE.test(tokens[0])) return null
    day = Number(tokens[0])
  }

  if (day !== undefined && (day < 1 || day > daysInMonth(year, month ?? 1))) {
    return null
  }

  return day !== undefined ? { year, month, day } : month !== undefined ? { year, month } : { year }
}

/**
 * Parses an ISO 8601 calendar date: "YYYY-MM-DD" or "YYYY-MM".
 * The year uses the existing GEDCOM rule range (1 to 4 digits, year >= 1,
 * constants unchanged). The month must be 01 to 12 and the day must be 01 to
 * the Gregorian month length, so impossible forms ("1945-13-01",
 * "2023-02-29") fail to parse. Forms with a time part
 * ("1945-03-15T10:00:00") match no pattern here and fail: never drop a part
 * and then invent precision from what is left. A year only ("1945") is
 * already handled by the GEDCOM YEAR rule above.
 */
function parseIsoDate(normalized: string): EventDateComponents | null {
  const ymd = normalized.match(ISO_YMD_RE)
  if (ymd) {
    const year = Number(ymd[1])
    const month = Number(ymd[2])
    const day = Number(ymd[3])
    if (year < 1 || month < 1 || month > 12) return null
    if (day < 1 || day > daysInMonth(year, month)) return null
    return { year, month, day }
  }
  const ym = normalized.match(ISO_YM_RE)
  if (ym) {
    const year = Number(ym[1])
    const month = Number(ym[2])
    if (year < 1 || month < 1 || month > 12) return null
    return { year, month }
  }
  return null
}

/**
 * Parses one date without keywords at the plain date position: tries
 * the GEDCOM format first so all old behaviour stays identical, then
 * falls back to ISO 8601. Input failing both returns null.
 */
function parsePlainDate(normalized: string): EventDateComponents | null {
  return parseExactTokens(normalized) ?? parseIsoDate(normalized)
}

/**
 * Parses a GEDCOM date string into a ParsedEventDate object.
 * A failed parse does NOT throw: returns ABOUT without components, with
 * originalDateString exactly as the input.
 */
export function parseEventDate(input: string): ParsedEventDate {
  const original = typeof input === 'string' ? input : String(input)
  const base = { originalDateString: original }
  const normalized = normalize(original)

  if (normalized.length === 0) {
    return { dateKind: 'ABOUT', ...base }
  }

  // RANGE: BET <DATE> AND <DATE>, both sides must be valid.
  const rangeMatch = normalized.match(/^BET\s+(.+?)\s+AND\s+(.+)$/)
  if (rangeMatch) {
    const from = parseExactTokens(rangeMatch[1].trim())
    const to = parseExactTokens(rangeMatch[2].trim())
    if (from && to) {
      return { dateKind: 'RANGE', from, to, ...base }
    }
    // "BET" without AND, or one broken side: never invent precision.
    return { dateKind: 'ABOUT', ...base }
  }

  // Loose-precision keywords: take the rest as a plain date
  // (GEDCOM or ISO 8601).
  const keywordMatch = normalized.match(/^(ABT|ABOUT|BEF|BEFORE|AFT|AFTER)\s+(.+)$/)
  if (keywordMatch) {
    const inner = parsePlainDate(keywordMatch[2].trim())
    if (!inner) return { dateKind: 'ABOUT', ...base }
    const kindMap = {
      ABT: 'ABOUT', ABOUT: 'ABOUT',
      BEF: 'BEFORE', BEFORE: 'BEFORE',
      AFT: 'AFTER', AFTER: 'AFTER',
    } as const
    return { dateKind: kindMap[keywordMatch[1] as keyof typeof kindMap], ...inner, ...base }
  }

  // No keyword: must be a valid plain date (GEDCOM or ISO 8601),
  // otherwise fall back to ABOUT.
  const exact = parsePlainDate(normalized)
  if (exact) {
    return { dateKind: 'EXACT', ...exact, ...base }
  }
  return { dateKind: 'ABOUT', ...base }
}
