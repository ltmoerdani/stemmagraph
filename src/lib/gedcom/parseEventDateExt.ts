// GEDCOM 7 DATE parsing extension for v459 phase 1: periods (FROM/TO) and
// phrases (INT). The existing parseEventDate.ts already handles EXACT, ABT,
// BEF, AFT, and the BET..AND range; this module adds the remaining two forms
// from the Date chapter of the GEDCOM 7.0.18 spec with the same pattern:
// never throws, a failed parse falls back to ABOUT without inventing precision,
// originalDateString always intact.
//
// Delegation: input that is not FROM/TO/INT is passed through intact to
// parseEventDate so existing behaviour does not change at all.
// Pure functions: no DB, no env, no side effects.
//
// v459b extension (integration phase): calendar dates and epochs.
// Grammar type-Date (gedcom.io, accessed 19 Nov 2026):
//   date = [calendar D] [[day D] month D] year [D epoch]
//   calendar = GREGORIAN / JULIAN / FRENCH_R / HEBREW / extTag
//   epoch = BCE / extTag
// Calendar-shaped input is parsed as dateKind CAL that stores the date
// body verbatim (without the calendar prefix and without the epoch) so the
// formatter can write it back exactly like the source, including for
// non-Gregorian months (HEBREW) that are not mapped in this phase.
// Calendar extTags that are not in the official list are flagged with the
// UNKNOWN_CALENDAR issue on the result: structured error, no throw.

import { parseEventDate } from './parseEventDate'
import type { EventDateComponents, ParsedEventDate } from './parseEventDate'

/** GEDCOM 7 period: FROM and/or TO. An empty side is null, never a guess. */
export interface ParsedEventDatePeriod {
  dateKind: 'PERIOD'
  /** Original input string, intact with no changes at all. */
  originalDateString: string
  /** FROM component, null when the input has no FROM. */
  from: EventDateComponents | null
  /** TO component, null when the input has no TO. */
  to: EventDateComponents | null
}

/** GEDCOM 7 phrase: INT followed by free text, kept verbatim. */
export interface ParsedEventDatePhrase {
  dateKind: 'PHRASE'
  /** Original input string, intact with no changes at all. */
  originalDateString: string
  /** Text after the INT keyword, intact with no case normalization. */
  phrase: string
}

/**
 * GEDCOM 7 calendar date (v459b): the calendar prefix and epoch are
 * separated, and the date body is stored verbatim so the formatter can
 * write it back identically without mapping non-Gregorian months.
 */
export interface ParsedEventDateCal {
  dateKind: 'CALENDAR'
  /** Original input string, intact with no changes at all. */
  originalDateString: string
  /** Capitalized calendar tag: official or an extTag without @#D..@. */
  calendar: string
  /** Verbatim prefix form for identical write-back (e.g. "@#DJULIAN@"). */
  prefixVerbatim: string
  /** true when the calendar is not a member of the official spec list (extTag). */
  unknownCalendar: boolean
  /** Verbatim epoch when stated (e.g. "BCE"), undefined otherwise. */
  epoch?: string
  /** Date body after the calendar prefix and epoch, verbatim and whitespace-folded. */
  body: string
  /** Equivalent Gregorian components when the body is recognized by the plain parser. */
  components?: EventDateComponents
  /** Structured findings, e.g. UNKNOWN_CALENDAR; no throw. */
  issues?: string[]
}

/** Extended parse result: the existing union plus PERIOD, PHRASE, CALENDAR. */
export type ParsedEventDateExt =
  | ParsedEventDate
  | ParsedEventDatePeriod
  | ParsedEventDatePhrase
  | ParsedEventDateCal

/** Official GEDCOM 7 type-Date calendars (accessed 19 Nov 2026). */
const OFFICIAL_CALENDARS: ReadonlySet<string> = new Set([
  'GREGORIAN', 'JULIAN', 'FRENCH_R', 'HEBREW',
])

/** Folds whitespace and trims without changing capitalization (verbatim phrase). */
function fold(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ')
}

/**
 * Parses one plain date side for FROM/TO: only EXACT is valid per spec
 * (a simple date, not a keyword date value). Returns null for an invalid
 * side or an impossible date, without inventing precision.
 */
function parseSide(raw: string): EventDateComponents | null {
  const parsed = parseEventDate(raw)
  if (parsed.dateKind !== 'EXACT') return null
  return { year: parsed.year, month: parsed.month, day: parsed.day }
}

/**
 * Parses a GEDCOM 7 DATE with period and phrase support.
 *
 * Matching order (case-insensitive on the keyword):
 *   FROM <date> TO <date> becomes a PERIOD with both sides
 *   FROM <date> becomes a PERIOD with from only
 *   TO <date> becomes a PERIOD with to only
 *   INT <text> becomes a verbatim PHRASE
 *   otherwise it is delegated to parseEventDate (EXACT/ABOUT/BEF/AFT/BET-AND)
 *
 * FROM/TO with an invalid side (e.g. a keyword side or an impossible
 * date) falls back to ABOUT with the original intact, consistent with the
 * parseEventDate discipline: a failed parse must not invent precision.
 */
export function parseEventDateExt(input: string): ParsedEventDateExt {
  const folded = fold(input)

  // The calendar is checked first: the prefix binds to the body after it
  // (spec 6.3, the existing parser-stat-cal pattern) and always sits at the start.
  const cal = matchCalendarPrefix(folded, input)
  if (cal !== null) return cal

  const fromTo = /^FROM\s+(.+?)\s+TO\s+(.+)$/i.exec(folded)
  if (fromTo) {
    const from = parseSide(fromTo[1] ?? '')
    const to = parseSide(fromTo[2] ?? '')
    if (from && to) {
      return { dateKind: 'PERIOD', originalDateString: input, from, to }
    }
    return { dateKind: 'ABOUT', originalDateString: input }
  }

  const fromOnly = /^FROM\s+(.+)$/i.exec(folded)
  if (fromOnly) {
    const from = parseSide(fromOnly[1] ?? '')
    if (from) {
      return { dateKind: 'PERIOD', originalDateString: input, from, to: null }
    }
    return { dateKind: 'ABOUT', originalDateString: input }
  }

  const toOnly = /^TO\s+(.+)$/i.exec(folded)
  if (toOnly) {
    const to = parseSide(toOnly[1] ?? '')
    if (to) {
      return { dateKind: 'PERIOD', originalDateString: input, from: null, to }
    }
    return { dateKind: 'ABOUT', originalDateString: input }
  }

  const phrase = /^INT\s+(.+)$/i.exec(folded)
  if (phrase) {
    return {
      dateKind: 'PHRASE',
      originalDateString: input,
      // Phrase text from the original input after the INT keyword, verbatim.
      phrase: extractPhraseVerbatim(input),
    }
  }

  return parseEventDate(input)
}

/** Takes the text after the INT keyword from the original input, verbatim. */
function extractPhraseVerbatim(raw: string): string {
  const m = /\bINT\s+(.+)$/i.exec(raw.trim().replace(/\s+/g, ' '))
  return m?.[1] ?? ''
}

/**
 * Detects a calendar prefix at the start of the payload: the escape form
 * @#DTAG@ or a plain name. Official tags and extTags (underscore) are both
 * accepted; extTags are flagged UNKNOWN_CALENDAR on the result, no throw.
 * Returns null when the payload start is not a calendar prefix.
 */
function matchCalendarPrefix(
  folded: string,
  original: string,
): ParsedEventDateCal | null {
  const atForm = /^@#D([A-Za-z0-9_]+)@\s+(.+)$/.exec(folded)
  const plainForm = /^([A-Za-z][A-Za-z0-9_]*|_[A-Za-z0-9_]+)\s+(.+)$/.exec(folded)
  const tag = atForm?.[1] ?? plainForm?.[1]
  if (tag === undefined) return null

  const upper = tag.toUpperCase()
  const isExt = upper.startsWith('_')
  const official = !isExt && OFFICIAL_CALENDARS.has(upper)
  // Only official calendars, the escape form @#D..@, or an underscore extTag
  // are treated as a calendar prefix; other words (e.g. FROM,
  // TO, INT) fall through to the keyword rules below.
  if (!official && atForm === null && !isExt) return null

  const body = (atForm?.[2] ?? plainForm?.[2] ?? '').trim()
  const issues: string[] = []
  const normalizedTag = upper
  if (!official) {
    issues.push('UNKNOWN_CALENDAR')
  }

  // Epoch at the end of the body: official BCE or a verbatim extTag.
  const epochForm = /\s+(BCE|_[A-Za-z0-9_]+)$/.exec(body)
  let rest = body
  let epoch: string | undefined
  if (epochForm !== null) {
    epoch = epochForm[1]
    rest = body.slice(0, epochForm.index).trim()
  }

  const inner = rest === '' ? null : parseSide(rest)
  const prefixVerbatim = atForm !== null ? `@#D${tag}@` : (tag ?? upper)
  const result: ParsedEventDateCal = {
    dateKind: 'CALENDAR',
    originalDateString: original,
    calendar: normalizedTag,
    prefixVerbatim,
    unknownCalendar: issues.length > 0,
    body: rest,
    ...(epoch !== undefined ? { epoch } : {}),
    ...(inner !== null ? { components: inner } : {}),
  }
  return issues.length > 0 ? { ...result, issues } : result
}

/**
 * Fail-closed gate v459b (AC4): the TIME sub-structure is only valid on
 * DateExact per the type-DATE spec; TIME on DatePeriod (FROM/TO) is rejected.
 * Returns a structured violation code or null when valid. No
 * throw: the caller decides how to flag the failure.
 */
export function dateSubstructureViolation(
  parsed: ParsedEventDateExt,
  hasTimeSubstructure: boolean,
): 'TIME_ON_PERIOD' | null {
  if (hasTimeSubstructure && parsed.dateKind === 'PERIOD') return 'TIME_ON_PERIOD'
  return null
}
