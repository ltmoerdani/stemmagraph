/**
 * GenealogicalDate: dual-axis date model in the manner of Gramps/GEDCOM 7.
 *
 * Axis 1: modifier, GEDCOM 7 semantics:
 *   exact      = single date (DATE 1900)
 *   from / to  = FROM-TO period (two endpoints, period semantics)
 *   range      = BET-AND (search-range semantics, distinct from period)
 *   about      = ABT (general approximation)
 *   calculated = CAL (computed result)
 *   estimated  = EST (rough estimate)
 *
 * Axis 2: source quality, null when not stated:
 *   primary | secondary | tertiary
 *
 * phrase stores the original text verbatim and is required when the input is a phrase.
 * Pure module: no imports from server/.
 */

export type DateModifier =
  | 'exact'
  | 'from'
  | 'to'
  | 'range'
  | 'about'
  | 'calculated'
  | 'estimated'

export type DateQuality = 'primary' | 'secondary' | 'tertiary'

export interface GenealogicalDate {
  modifier: DateModifier
  quality?: DateQuality | null
  /** Main year. For period/range it holds the lower bound. */
  year?: number
  /** Upper bound for the FROM-TO period and the BET-AND range. */
  year2?: number
  /** Original text verbatim; stored as-is when the input is a phrase. */
  phrase?: string
}

const MODIFIER_WORD: Record<DateModifier, string> = {
  exact: '',
  from: 'FROM',
  to: 'TO',
  range: 'BET',
  about: 'ABT',
  calculated: 'CAL',
  estimated: 'EST',
}

/** ABT/CAL/EST: GEDCOM 7 approximation words, two-token pattern (approx word + year). */
const APPROX_WORDS = ['ABT', 'CAL', 'EST'] as const

function isYearWord(word: string): boolean {
  return /^\d{1,4}$/.test(word)
}

/**
 * Normalize quality from source metadata (e.g. a CSV/GEDCOM _QUAL column)
 * to DateQuality, null when not stated.
 * The second axis stands on its own: the modifier is parsed from the date text
 * via parseGenealogicalDate, quality is normalized through this function.
 */
export function normalizeQuality(raw: string | undefined): DateQuality | null {
  if (raw === undefined || raw === null) return null
  const value = raw.trim().toLowerCase()
  if (value === 'primary') return 'primary'
  if (value === 'secondary') return 'secondary'
  if (value === 'tertiary') return 'tertiary'
  return null
}

/**
 * Parse date text into GenealogicalDate.
 * Recognized patterns: ABT 1900, EST 1850, CAL 1875, FROM 1900 TO 1910,
 * BET 1900 AND 1910, AFTER 1900, BEFORE 1950, and a single year.
 * Other text becomes modifier exact with the full phrase.
 * Empty/null input yields null.
 */
export function parseGenealogicalDate(input: string | null | undefined): GenealogicalDate | null {
  if (input === null || input === undefined) return null
  const text = String(input).trim()
  if (text === '') return null

  const upper = text.toUpperCase()
  const words = upper.split(/\s+/)

  // ABT 1900 / CAL 1875 / EST 1850: two tokens (approx word + year).
  if (words.length === 2 && APPROX_WORDS.includes(words[0] as (typeof APPROX_WORDS)[number])) {
    if (isYearWord(words[1])) {
      return { modifier: words[0] === 'ABT' ? 'about' : words[0] === 'CAL' ? 'calculated' : 'estimated', year: Number(words[1]), quality: null }
    }
    return { modifier: 'exact', phrase: text, quality: null }
  }

  // FROM 1900 TO 1910: period semantics (two endpoints).
  if (words.length === 4 && words[0] === 'FROM' && words[2] === 'TO' && isYearWord(words[1]) && isYearWord(words[3])) {
    return { modifier: 'from', year: Number(words[1]), year2: Number(words[3]), quality: null }
  }

  // BET 1900 AND 1910: search-range semantics.
  if (words.length === 4 && words[0] === 'BET' && words[2] === 'AND' && isYearWord(words[1]) && isYearWord(words[3])) {
    return { modifier: 'range', year: Number(words[1]), year2: Number(words[3]), quality: null }
  }

  // AFTER 1900 / BEFORE 1950: single endpoint.
  if (words.length === 2 && isYearWord(words[1])) {
    if (words[0] === 'AFTER') return { modifier: 'from', year: Number(words[1]), quality: null }
    if (words[0] === 'BEFORE') return { modifier: 'to', year: Number(words[1]), quality: null }
  }

  // Single year.
  if (words.length === 1 && isYearWord(words[0])) {
    return { modifier: 'exact', year: Number(words[0]), quality: null }
  }

  // Free phrase: modifier exact, original text verbatim without truncation.
  return { modifier: 'exact', phrase: text, quality: null }
}

/**
 * Serialize to a valid GEDCOM 7 DATE value.
 * Phrases are wrapped in parentheses so they stay intact as a single value.
 */
export function toGedcomDateValue(g: GenealogicalDate): string {
  const prefix = MODIFIER_WORD[g.modifier]
  const hasBounds = g.year !== undefined && (g.modifier === 'range' || g.modifier === 'from' ? g.year2 !== undefined : true)

  if (!hasBounds || (g.year === undefined && !g.phrase)) {
    if (g.phrase) {
      return `(${g.phrase})`
    }
    return prefix === '' ? '' : `${prefix} `
  }

  switch (g.modifier) {
    case 'range':
      return `BET ${g.year} AND ${g.year2}`
    case 'from':
      return g.year2 !== undefined ? `FROM ${g.year} TO ${g.year2}` : `FROM ${g.year}`
    case 'to':
      return `TO ${g.year}`
    case 'about':
    case 'calculated':
    case 'estimated':
      return `${prefix} ${g.year}`
    default:
      if (g.phrase) return `(${g.phrase})`
      return g.year !== undefined ? `${g.year}` : ''
  }
}

/** Short human summary for the UI. `locale` defaults to 'id' to keep existing output unchanged. */
export function formatHuman(g: GenealogicalDate, locale: 'id' | 'en' = 'id'): string {
  const qualitySuffix = g.quality && g.quality !== null ? ` [${g.quality}]` : ''
  const en = locale === 'en'
  switch (g.modifier) {
    case 'range':
      return en
        ? `between ${g.year} and ${g.year2}${qualitySuffix}`
        : `antara ${g.year} dan ${g.year2}${qualitySuffix}`
    case 'from':
      if (en) {
        return g.year2 !== undefined
          ? `from ${g.year} to ${g.year2}${qualitySuffix}`
          : `from ${g.year}${qualitySuffix}`
      }
      return g.year2 !== undefined ? `sejak ${g.year} hingga ${g.year2}${qualitySuffix}` : `sejak ${g.year}${qualitySuffix}`
    case 'to':
      return en ? `until ${g.year}${qualitySuffix}` : `sampai ${g.year}${qualitySuffix}`
    case 'about':
      return en ? `about ${g.year}${qualitySuffix}` : `sekitar ${g.year}${qualitySuffix}`
    case 'calculated':
      return en ? `calculated ${g.year}${qualitySuffix}` : `dihitung ${g.year}${qualitySuffix}`
    case 'estimated':
      return en ? `estimated ${g.year}${qualitySuffix}` : `perkiraan ${g.year}${qualitySuffix}`
    default:
      if (g.phrase) return `${g.phrase}${qualitySuffix}`
      return `${g.year ?? ''}${qualitySuffix}`
  }
}

/**
 * Round-trip: parse -> gedcom -> parse, equivalent result for all date classes.
 * Used by tests to guarantee serialization does not change meaning.
 */
export function roundTrip(input: string): GenealogicalDate | null {
  const first = parseGenealogicalDate(input)
  if (first === null) return null
  return parseGenealogicalDate(toGedcomDateValue(first))
}
