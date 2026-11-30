/**
 * Living family statistics (v267 phase i): pure module for living statistics,
 * pillar 2 of VISION-stemmagraph. No server/ imports, no prisma, no fetch, no
 * network: a pure transformation of the member array into numbers.
 *
 * Contract: computeLivingStats(members) follows the required signature; the
 * second parameter now is optional (defaults to the system clock) so
 * single-argument calls stay valid. Injecting now is used by tests for full
 * determinism and is ready for the stats snapshots of the next phase.
 *
 * Local date parsing: strict YYYY-MM-DD with a 4-digit year and calendar
 * validation (month 01-12, day within the Gregorian month length). The
 * existing utils were judged unsuitable for this shape: parseEventDate
 * (src/lib/gedcom) accepts 1-4 digit years and other GEDCOM shapes,
 * parseGenealogicalDate (src/lib/genealogy) returns a phrase for free text
 * without complete date components. Per the contract a small local parser is
 * used; zero new dependencies.
 *
 * Output semantics:
 *   total = number of all members.
 *   living / deceased = partition by isAlive.
 *   unknownBirthDate = number of members (living and deceased) whose
 *   birthDate fails to parse. A deceased member without a birth date
 *   automatically leaves the average age because the sample must be parseable
 *   in both directions.
 *   ageBuckets = only LIVING members with a parseable birthDate, full years
 *   of age measured against now. A birth date in the future (negative age)
 *   enters no bucket and is not unknown because it parses.
 *   avgLifespanYears = mean age of deceased members whose birthDate AND
 *   deathDate parse, rounded to 1 decimal; null when there is no sample.
 *   generations = min and max of generation across all members; an empty
 *   array yields { min: 0, max: 0 }.
 *
 * Deterministic: no randomness, no hidden clock on the data path (now is
 * explicit when injected), input order does not change the result.
 */

export interface LivingStatsMember {
  birthDate: string
  deathDate: string | null
  isAlive: boolean
  generation: number
}

export const AGE_BUCKETS = ['0-17', '18-30', '31-45', '46-60', '61-75', '76+'] as const

export type AgeBucketKey = (typeof AGE_BUCKETS)[number]

export interface LivingStatsResult {
  total: number
  living: number
  deceased: number
  unknownBirthDate: number
  generations: { min: number; max: number }
  avgLifespanYears: number | null
  ageBuckets: Record<AgeBucketKey, number>
}

interface Ymd {
  y: number
  m: number
  d: number
}

const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/

function isLeapYear(y: number): boolean {
  return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)
}

function daysInMonth(y: number, m: number): number {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (m === 2 && isLeapYear(y)) return 29
  return lengths[m - 1]
}

/** Strict local parser: YYYY-MM-DD, 4-digit year, Gregorian calendar. */
function parseLocalYmd(input: string | null | undefined): Ymd | null {
  if (input === null || input === undefined) return null
  const match = YMD_RE.exec(String(input).trim())
  if (!match) return null
  const y = Number(match[1])
  const m = Number(match[2])
  const d = Number(match[3])
  if (m < 1 || m > 12) return null
  if (d < 1 || d > daysInMonth(y, m)) return null
  return { y, m, d }
}

/** Calendar components from a Date in UTC so there is no timezone offset. */
function utcYmd(date: Date): Ymd {
  return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() }
}

/** Full years of age between two calendar dates (anniversary not yet passed: minus 1). */
function fullYears(from: Ymd, to: Ymd): number {
  let age = to.y - from.y
  if (to.m < from.m || (to.m === from.m && to.d < from.d)) age -= 1
  return age
}

function emptyBuckets(): Record<AgeBucketKey, number> {
  return { '0-17': 0, '18-30': 0, '31-45': 0, '46-60': 0, '61-75': 0, '76+': 0 }
}

function bucketForAge(age: number): AgeBucketKey | null {
  if (age < 0) return null
  if (age <= 17) return '0-17'
  if (age <= 30) return '18-30'
  if (age <= 45) return '31-45'
  if (age <= 60) return '46-60'
  if (age <= 75) return '61-75'
  return '76+'
}

export function computeLivingStats(
  members: LivingStatsMember[],
  now: Date = new Date(),
): LivingStatsResult {
  const ref = utcYmd(now)
  const buckets = emptyBuckets()

  let living = 0
  let deceased = 0
  let unknownBirthDate = 0
  let minGeneration = Number.POSITIVE_INFINITY
  let maxGeneration = Number.NEGATIVE_INFINITY
  let lifespanSum = 0
  let lifespanCount = 0

  for (const member of members) {
    if (member.isAlive) living += 1
    else deceased += 1

    if (member.generation < minGeneration) minGeneration = member.generation
    if (member.generation > maxGeneration) maxGeneration = member.generation

    const birth = parseLocalYmd(member.birthDate)
    if (birth === null) {
      unknownBirthDate += 1
      continue
    }

    if (member.isAlive) {
      const key = bucketForAge(fullYears(birth, ref))
      if (key !== null) buckets[key] += 1
      continue
    }

    const death = parseLocalYmd(member.deathDate)
    if (death === null) continue
    const ageAtDeath = fullYears(birth, death)
    if (ageAtDeath < 0) continue
    lifespanSum += ageAtDeath
    lifespanCount += 1
  }

  const hasMembers = members.length > 0

  return {
    total: members.length,
    living,
    deceased,
    unknownBirthDate,
    generations: {
      min: hasMembers ? minGeneration : 0,
      max: hasMembers ? maxGeneration : 0,
    },
    avgLifespanYears: lifespanCount === 0 ? null : Math.round((lifespanSum / lifespanCount) * 10) / 10,
    ageBuckets: buckets,
  }
}
