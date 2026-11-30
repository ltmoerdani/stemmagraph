// Sibling age axis and age-phrase composition (GAP #6 Pillar 3).
// Sources: notes 401 (adik page of KBBI edition III) and notes 404
// (bookkeeping asymmetry: kakak ipar is not recorded as a sub-entry).
// Pure functions, no react, zustand, prisma, or server dependency.

export type AgeAxis = 'older' | 'younger' | 'unknown'

export interface AgeCompositeResult {
  base: string
  axis: AgeAxis
  dictionaryRecorded: boolean
}

interface CompositeEntry {
  base: 'adik' | 'kakak'
  axis: AgeAxis
  dictionaryRecorded: boolean
}

/**
 * Official age composites: six sub-entries of the adik page in KBBI edition III
 * (dictionaryRecorded true) plus kakak ipar as a productive
 * composition not recorded in the dictionary (dictionaryRecorded false).
 * The age axis is an attribute, not a new kind.
 */
const AGE_COMPOSITES: Record<string, CompositeEntry> = {
  'adik bungsu': { base: 'adik', axis: 'younger', dictionaryRecorded: true },
  'adik ipar': { base: 'adik', axis: 'younger', dictionaryRecorded: true },
  'adik seayah': { base: 'adik', axis: 'younger', dictionaryRecorded: true },
  'adik seibu': { base: 'adik', axis: 'younger', dictionaryRecorded: true },
  'adik seibu seayah': { base: 'adik', axis: 'younger', dictionaryRecorded: true },
  'adik sepupu': { base: 'adik', axis: 'younger', dictionaryRecorded: true },
  'kakak ipar': { base: 'kakak', axis: 'older', dictionaryRecorded: false },
}

/** Phrase normalization: trim, lowercase, collapse double spaces. */
function normalize(phrase: string): string {
  return phrase
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

function toTime(value: string | Date | null | undefined): number | null {
  if (value === null || value === undefined) return null
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.getTime()
  }
  if (value.trim() === '') return null
  const time = new Date(value).getTime()
  return Number.isNaN(time) ? null : time
}

/**
 * Compare two optional birth dates.
 * older when A was born earlier, younger when A was born later,
 * unknown when either is missing, invalid, or the dates are identical.
 * Never throws.
 */
export function resolveSiblingAgeAxis(
  birthA: string | Date | null | undefined,
  birthB: string | Date | null | undefined,
): AgeAxis {
  const timeA = toTime(birthA)
  const timeB = toTime(birthB)
  if (timeA === null || timeB === null) return 'unknown'
  if (timeA === timeB) return 'unknown'
  return timeA < timeB ? 'older' : 'younger'
}

/**
 * Recognize an age composite phrase. Return null when the phrase is unrecognized,
 * including adik or kakak without an age qualifier.
 */
export function resolveAgeCompositePhrase(phrase: string): AgeCompositeResult | null {
  const key = normalize(phrase)
  const entry = AGE_COMPOSITES[key]
  if (entry === undefined) return null
  return {
    base: entry.base,
    axis: entry.axis,
    dictionaryRecorded: entry.dictionaryRecorded,
  }
}
