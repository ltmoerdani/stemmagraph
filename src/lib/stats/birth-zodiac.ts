/**
 * Births by zodiac (v335 phase i): pure module for the birth count per
 * Western tropical zodiac sign, pillar 2 of VISION-stemmagraph. Anchor:
 * wt_statistic.php line 402 getBirthsByZodiacSign(), delegating to
 * ZodiacLabels::translateKeys(eventRepository->getBirthsByZodiacSign()). The
 * canonical English Title Case keys stay in this module; locale translation
 * is the view's concern. No server/ imports, no prisma, no fetch: a pure
 * transformation of partial date arrays.
 *
 * Sign boundaries (internal design decision of contract v335, not an
 * institutional standard; there is no official genealogical standard):
 *   Aries 3/21-4/19, Taurus 4/20-5/20, Gemini 5/21-6/20, Cancer 6/21-7/22,
 *   Leo 7/23-8/22, Virgo 8/23-9/22, Libra 9/23-10/22, Scorpio 10/23-11/21,
 *   Sagittarius 11/22-12/21, Capricorn 12/22-1/19, Aquarius 1/20-2/18, Pisces
 *   2/19-3/20. 29 February in a leap year falls in Pisces (the 2/19-3/20
 *   range accommodates it). 29 February in a non-leap year THROWS (invalid
 *   day). The year has no range restriction, there is no cutoff.
 *
 * Two layers of checking are kept strictly separate (pattern v308/v318/v320):
 *   - The strict parser THROWS an Error with the field name and element
 *   index: entry not an object, birthDate not an object, date not a string,
 *   month not an integer 1-12, day outside the month range (Gregorian leap
 *   year for February). Silent filtering at the parser level is FORBIDDEN.
 *   - A date without a complete year month day is legitimately empty data:
 *   counted in excludedEmpty, not thrown.
 *
 * Output semantics: an empty input still returns { items: [], totalDated: 0,
 * excludedEmpty: 0 } without throwing. items only holds signs with count > 0,
 * ordered count desc, tie alphabetical asc by lowercase label, so input order
 * does not change the output.
 */

/** One birth entry: birthDate optional in the style of the PartialDate column. */
export interface BirthZodiacEntry {
  birthDate?: {
    date?: string
    year?: number
    month?: number
    day?: number
  }
}

/** One result row: the canonical English label and its count. */
export interface BirthZodiacItem {
  label: string
  count: number
}

/** Final payload: filtered items plus the counted vs excluded recap. */
export interface BirthZodiacPayload {
  items: BirthZodiacItem[]
  totalDated: number
  excludedEmpty: number
}

/** Canonical labels of the 12 signs, alphabetical order for a stable shape. */
export const ZODIAC_LABELS = [
  'Aquarius',
  'Aries',
  'Cancer',
  'Capricorn',
  'Gemini',
  'Leo',
  'Libra',
  'Pisces',
  'Sagittarius',
  'Scorpio',
  'Taurus',
  'Virgo',
] as const

/** Start boundary of each sign across the year; 1/1-1/19 still counts as Capricorn. */
const ZODIAC_STARTS: Array<{ month: number; day: number; label: string }> = [
  { month: 1, day: 20, label: 'Aquarius' },
  { month: 2, day: 19, label: 'Pisces' },
  { month: 3, day: 21, label: 'Aries' },
  { month: 4, day: 20, label: 'Taurus' },
  { month: 5, day: 21, label: 'Gemini' },
  { month: 6, day: 21, label: 'Cancer' },
  { month: 7, day: 23, label: 'Leo' },
  { month: 8, day: 23, label: 'Virgo' },
  { month: 9, day: 23, label: 'Libra' },
  { month: 10, day: 23, label: 'Scorpio' },
  { month: 11, day: 22, label: 'Sagittarius' },
  { month: 12, day: 22, label: 'Capricorn' },
]

/** Maximum day per month, February in a non-leap year. */
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

/** Gregorian leap year: divisible by 4, except centuries not divisible by 400. */
function isGregorianLeap(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
}

/** Validate one entry; throw an Error with the index and field name. */
function assertBirthZodiacEntry(raw: unknown, index: number): BirthZodiacEntry {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`birth zodiac entry[${index}]: not an object`)
  }
  const rec = raw as Record<string, unknown>
  const birthDate = rec.birthDate
  if (birthDate === undefined || birthDate === null) {
    return {}
  }
  if (typeof birthDate !== 'object' || Array.isArray(birthDate)) {
    throw new Error(`birth zodiac entry[${index}].birthDate: not an object`)
  }
  const dateRec = birthDate as Record<string, unknown>
  const date = dateRec.date
  if (date !== undefined && date !== null && typeof date !== 'string') {
    throw new Error(`birth zodiac entry[${index}].birthDate.date: not a string`)
  }
  return { birthDate: dateRec as BirthZodiacEntry['birthDate'] }
}

/**
 * Return (year, month, day) when complete; a partial or empty value returns
 * null so it is counted in excludedEmpty. A wrong type other than
 * undefined/null is treated as a broken payload and throws.
 */
function readCompleteDate(
  birthDate: BirthZodiacEntry['birthDate'],
  index: number,
): { year: number; month: number; day: number } | null {
  if (birthDate === undefined || birthDate === null) {
    return null
  }
  const rec = birthDate as Record<string, unknown>
  const fields = ['year', 'month', 'day'] as const
  const values: Record<(typeof fields)[number], number> = { year: 0, month: 0, day: 0 }
  for (const field of fields) {
    const value = rec[field]
    if (value === undefined || value === null) {
      return null
    }
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      throw new Error(`birth zodiac entry[${index}].birthDate.${field}: not an integer`)
    }
    values[field] = value
  }
  if (values.month < 1 || values.month > 12) {
    throw new Error(`birth zodiac entry[${index}].birthDate.month: out of range 1-12`)
  }
  const maxDay =
    values.month === 2 && isGregorianLeap(values.year) ? 29 : DAYS_IN_MONTH[values.month - 1]
  if (values.day < 1 || values.day > maxDay) {
    throw new Error(`birth zodiac entry[${index}].birthDate.day: out of range for the month`)
  }
  return { year: values.year, month: values.month, day: values.day }
}

/** Map (month, day) to the canonical English Title Case sign label. */
function zodiacLabelFor(month: number, day: number): string {
  let label = 'Capricorn'
  for (const start of ZODIAC_STARTS) {
    if (month > start.month || (month === start.month && day >= start.day)) {
      label = start.label
    }
  }
  return label
}

/**
 * Compute births per zodiac sign from partial entries. Strict parser,
 * deterministic output: items only count > 0, ordered count desc, tie
 * alphabetical asc by lowercase label.
 */
export function computeBirthsByZodiac(entries: unknown): BirthZodiacPayload {
  if (!Array.isArray(entries)) {
    throw new Error('birth zodiac: input is not an array')
  }
  const counts = new Map<string, number>()
  let totalDated = 0
  let excludedEmpty = 0
  for (let index = 0; index < entries.length; index += 1) {
    const entry = assertBirthZodiacEntry(entries[index], index)
    const date = readCompleteDate(entry.birthDate, index)
    if (date === null) {
      excludedEmpty += 1
      continue
    }
    const label = zodiacLabelFor(date.month, date.day)
    counts.set(label, (counts.get(label) ?? 0) + 1)
    totalDated += 1
  }
  const items = ZODIAC_LABELS.filter((label) => (counts.get(label) ?? 0) > 0)
    .map((label) => ({ label, count: counts.get(label) ?? 0 }))
    .sort((a, b) => {
      if (b.count !== a.count) {
        return b.count - a.count
      }
      return a.label.toLowerCase().localeCompare(b.label.toLowerCase())
    })
  return { items, totalDated, excludedEmpty }
}
