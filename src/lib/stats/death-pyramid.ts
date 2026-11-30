/**
 * Death pyramid per birth century (v330 phase i): pure module for the
 * age-at-death pyramid, one series per sex (female, male) per birth-century
 * cohort. Anchor: wt_statistic.php lines 527-535 getDeathsByCenturyAgeBandSex
 * delegating to LifeSpanRepository::deathsByCenturyAgeBandSex, feeding the
 * population pyramid widget on the LifeSpan tab.
 *
 * DEFINITION: age = anniversary-aware fullYears from birthDate to deathDate,
 * only complete EXACT y+m+d dates are counted; partial, non-EXACT, or
 * negative-age shapes are dropped silently. Cohort = birth century
 * floor(birthYear/100)*100.
 *
 * 10-year bands labeled 'n-m' (0-9, 10-19, etc.) ascending. MIN_SAMPLES guard
 * of 10: the TOTAL cohort sample (female plus male, sex U not counted) below
 * the threshold drops the whole cohort, not individual band rows. The output
 * band rows are a trimmed range: empty bands at the leading and trailing ends
 * are dropped, empty interior bands are kept as is (0/0). sex U goes into the
 * excludedUnknownSex counter, not into a series.
 *
 * Strict parser (pattern v308 through v329): parseDeathPyramidPersons THROWS
 * an indexed Error prefixed with death-pyramid on a malformed payload; an
 * invalid date is skipped per person, NOT thrown.
 *
 * Purely deterministic: no I/O, no Date.now, no random.
 */

/** Structured date in the style of the PartialDate column (relevant subset). */
export interface DeathPyramidGedDate {
  /** "EXACT" for a definite date; any other kind excludes the person. */
  dateKind: string
  yearStart: number | null
  monthStart: number | null
  dayStart: number | null
}

/** One person: birth date, death date, sex F M U. */
export interface DeathPyramidPerson {
  birthDate: DeathPyramidGedDate | null
  deathDate: DeathPyramidGedDate | null
  sex: 'F' | 'M' | 'U'
}

/** One pyramid band row labeled 'n-m' per sex series. */
export interface DeathPyramidBand {
  band: string
  female: number
  male: number
}

/** One birth-century cohort together with the band rows that passed the guard. */
export interface DeathPyramidCohort {
  century: number
  bands: DeathPyramidBand[]
  excludedUnknownSex: number
}

/** Final result: list of cohorts in ascending order. */
export interface DeathPyramidResult {
  cohorts: DeathPyramidCohort[]
}

/** Simple calendar date produced by EXACT parsing. */
interface Ymd {
  y: number
  m: number
  d: number
}

/** Width of a pyramid band in years (phase i contract). */
const BAND_SPAN = 10

/**
 * Minimum sample threshold PER COHORT: total female plus male across all
 * bands (sex U not counted). A display guard, not derived from any
 * institutional standard threshold (see the research notes below).
 */
const MIN_SAMPLES = 10

/** Complete EXACT date; month 1-12, day 1-31, no null component. */
function exactYmd(date: DeathPyramidGedDate | null): Ymd | null {
  if (date === null) return null
  if (date.dateKind !== 'EXACT') return null
  const { yearStart, monthStart, dayStart } = date
  if (yearStart === null || monthStart === null || dayStart === null) return null
  if (monthStart < 1 || monthStart > 12) return null
  if (dayStart < 1 || dayStart > 31) return null
  return { y: yearStart, m: monthStart, d: dayStart }
}

/** Full years of age between two calendar dates (pattern v267 v329). */
function fullYears(from: Ymd, to: Ymd): number {
  let age = to.y - from.y
  if (to.m < from.m || (to.m === from.m && to.d < from.d)) age -= 1
  return age
}

/** Per-cohort accumulator: age counts per series plus the U counter. */
interface CohortAcc {
  female: Map<number, number>
  male: Map<number, number>
  unknown: number
  maxAge: number
}

/**
 * Death pyramid per birth-century cohort: 10-year bands, independent female
 * and male series, MIN_SAMPLES guard on the TOTAL cohort sample (female plus
 * male), trimming only empty bands at the leading and trailing ends, output
 * sorted ascending per cohort and per band. Empty interior bands are pushed
 * as well.
 *
 * Research note 1: the official pyramid of statistical agencies (Census
 * International Data Base, Eurostat demo_pjangroup, UN WPP 2024) is
 * PERIOD-based (deaths within a time window), whereas the birth-century
 * dimension in this module is a genealogical extension that analogizes
 * classic cohort analysis; do not claim equivalence with an institutional
 * standard.
 * Research note 2: MIN_SAMPLES 10 is a display readability guard so the
 * pyramid is not noisy on small samples, not derived from any institutional
 * statistical threshold.
 */
export function computeDeathPyramid(persons: DeathPyramidPerson[]): DeathPyramidResult {
  const cohorts = new Map<number, CohortAcc>()
  for (const person of persons) {
    const birth = exactYmd(person.birthDate)
    if (birth === null) continue
    const death = exactYmd(person.deathDate)
    if (death === null) continue
    const age = fullYears(birth, death)
    if (age < 0) continue
    const century = Math.floor(birth.y / 100) * 100
    let acc = cohorts.get(century)
    if (acc === undefined) {
      acc = { female: new Map(), male: new Map(), unknown: 0, maxAge: 0 }
      cohorts.set(century, acc)
    }
    if (age > acc.maxAge) acc.maxAge = age
    if (person.sex === 'F') {
      acc.female.set(age, (acc.female.get(age) ?? 0) + 1)
    } else if (person.sex === 'M') {
      acc.male.set(age, (acc.male.get(age) ?? 0) + 1)
    } else {
      acc.unknown += 1
    }
  }
  const result: DeathPyramidCohort[] = []
  const centuries = [...cohorts.keys()].sort((a, b) => a - b)
  for (const century of centuries) {
    const acc = cohorts.get(century)
    if (acc === undefined) continue
    // PER-COHORT guard: total F+M sample across all bands; sex U is
    // not counted. Below the threshold: the whole cohort is dropped.
    let totalSamples = 0
    for (const value of acc.female.values()) totalSamples += value
    for (const value of acc.male.values()) totalSamples += value
    if (totalSamples < MIN_SAMPLES) continue
    const bandCount = Math.floor(acc.maxAge / BAND_SPAN) + 1
    const bands: DeathPyramidBand[] = []
    for (let i = 0; i < bandCount; i += 1) {
      const start = i * BAND_SPAN
      let female = 0
      let male = 0
      for (let age = start; age < start + BAND_SPAN; age += 1) {
        female += acc.female.get(age) ?? 0
        male += acc.male.get(age) ?? 0
      }
      bands.push({ band: `${start}-${start + BAND_SPAN - 1}`, female, male })
    }
    // Trim the ends only: empty leading and trailing bands are dropped,
    // empty interior bands (0/0) are kept as is. The
    // firstIdx and lastIdx pair always exists because totalSamples >= 10.
    const firstIdx = bands.findIndex((b) => b.female + b.male >= 1)
    const lastIdx = bands.findLastIndex((b) => b.female + b.male >= 1)
    result.push({
      century,
      bands: bands.slice(firstIdx, lastIdx + 1),
      excludedUnknownSex: acc.unknown,
    })
  }
  return { cohorts: result }
}

/** Validate one GedDate; null is valid, a malformed shape THROWS. */
function assertDate(raw: unknown, index: number, field: string): DeathPyramidGedDate | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw !== 'object') {
    throw new Error(`death-pyramid person[${index}].${field}: not an object or null`)
  }
  const date = raw as Record<string, unknown>
  for (const part of ['dateKind', 'yearStart', 'monthStart', 'dayStart'] as const) {
    if (!(part in date)) {
      throw new Error(`death-pyramid person[${index}].${field}.${part}: missing`)
    }
  }
  if (typeof date.dateKind !== 'string') {
    throw new Error(`death-pyramid person[${index}].${field}.dateKind: not a string`)
  }
  for (const part of ['yearStart', 'monthStart', 'dayStart'] as const) {
    const value = date[part]
    if (value !== null && typeof value !== 'number') {
      throw new Error(`death-pyramid person[${index}].${field}.${part}: must be a number or null`)
    }
  }
  return {
    dateKind: date.dateKind,
    yearStart: date.yearStart as number | null,
    monthStart: date.monthStart as number | null,
    dayStart: date.dayStart as number | null,
  }
}

/** Validate one indexed person; sex must be F M U. */
function assertPerson(raw: unknown, index: number): DeathPyramidPerson {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error(`death-pyramid person[${index}]: missing or not an object`)
  }
  const person = raw as Record<string, unknown>
  if (!('birthDate' in person)) {
    throw new Error(`death-pyramid person[${index}].birthDate: missing`)
  }
  if (!('deathDate' in person)) {
    throw new Error(`death-pyramid person[${index}].deathDate: missing`)
  }
  if (typeof person.sex !== 'string' || !['F', 'M', 'U'].includes(person.sex)) {
    throw new Error(`death-pyramid person[${index}].sex: not F M U`)
  }
  return {
    birthDate: assertDate(person.birthDate, index, 'birthDate'),
    deathDate: assertDate(person.deathDate, index, 'deathDate'),
    sex: person.sex as 'F' | 'M' | 'U',
  }
}

/**
 * Strict parser (pattern couple-age-gap v318): accepts an array of objects or
 * a JSON string holding an array. A malformed payload THROWS an indexed Error
 * prefixed with death-pyramid, never a silent filter at the structure level.
 */
export function parseDeathPyramidPersons(payload: unknown): DeathPyramidPerson[] {
  let raw: unknown[]
  if (typeof payload === 'string') {
    const parsed: unknown = JSON.parse(payload)
    if (!Array.isArray(parsed)) {
      throw new Error('death-pyramid: JSON payload is not an array')
    }
    raw = parsed
  } else {
    if (!Array.isArray(payload)) {
      throw new Error('death-pyramid: payload is not an array')
    }
    raw = payload
  }
  return raw.map((item, index) => assertPerson(item, index))
}
