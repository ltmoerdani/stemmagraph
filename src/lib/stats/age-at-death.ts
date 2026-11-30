/**
 * Age at death bands (v299 phase i): pure module for the age-at-death
 * distribution per decade over member data, pillar 2 of VISION-stemmagraph.
 * No server/ imports, no prisma, no fetch, no network: a pure transformation
 * of the member array into numbers.
 *
 * Contract: computeAgeAtDeathBands(members) accepts a list of members {
 * birthDate, deathDate, isAlive } and returns an aggregate result, or null
 * when the array is empty (null-guard pattern v267). Fixed decade bands: 0-9,
 * 10-19, 20-29, 30-39, 40-49, 50-59, 60-69, 70-79, 80+.
 *
 * Output semantics:
 *   Members with isAlive true are ignored entirely (not counted, not
 *   skipped). Deceased members with a null birthDate or deathDate, or a
 *   failed YMD parse, go to skippedMissing. Negative age (death before birth)
 *   goes to skippedPartial. The rest enter a decade band by full years of age
 *   (anniversary not yet passed: minus 1).
 *
 * Local date parsing: strict YYYY-MM-DD with a 4-digit year and Gregorian
 * calendar validation including leap years, the same pattern as age-groups.ts
 * (v269). The small local parser keeps the module self-contained and
 * add-only; zero new dependencies.
 *
 * Deterministic: no randomness, no system clock on the data path, aggregation
 * per member so input order does not change the result. Every band key is
 * always present in the output (value 0 when empty) so consumers do not need
 * to check each key one by one.
 */

export interface AgeAtDeathMember {
  birthDate: string | null
  deathDate: string | null
  isAlive: boolean
}

export interface AgeAtDeathBandsResult {
  bands: Record<string, number>
  counted: number
  skippedMissing: number
  skippedPartial: number
}

export const AGE_AT_DEATH_BAND_KEYS = [
  '0-9',
  '10-19',
  '20-29',
  '30-39',
  '40-49',
  '50-59',
  '60-69',
  '70-79',
  '80+',
] as const

export type AgeAtDeathBandKey = (typeof AGE_AT_DEATH_BAND_KEYS)[number]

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

function parseYmd(value: string | null): Ymd | null {
  if (value === null) return null
  const match = YMD_RE.exec(value)
  if (!match) return null
  const y = Number(match[1])
  const m = Number(match[2])
  const d = Number(match[3])
  if (m < 1 || m > 12) return null
  if (d < 1 || d > daysInMonth(y, m)) return null
  return { y, m, d }
}

function fullYearsAt(birth: Ymd, death: Ymd): number {
  let age = death.y - birth.y
  if (death.m < birth.m || (death.m === birth.m && death.d < birth.d)) {
    age -= 1
  }
  return age
}

function bandOf(age: number): AgeAtDeathBandKey {
  if (age >= 80) return '80+'
  const lo = Math.floor(age / 10) * 10
  return `${lo}-${lo + 9}` as AgeAtDeathBandKey
}

export function computeAgeAtDeathBands(
  members: AgeAtDeathMember[],
): AgeAtDeathBandsResult | null {
  if (members.length === 0) return null

  const bands = {} as Record<string, number>
  for (const key of AGE_AT_DEATH_BAND_KEYS) {
    bands[key] = 0
  }

  let counted = 0
  let skippedMissing = 0
  let skippedPartial = 0

  for (const member of members) {
    if (member.isAlive) continue

    const birth = parseYmd(member.birthDate)
    if (!birth) {
      skippedMissing += 1
      continue
    }

    const death = parseYmd(member.deathDate)
    if (!death) {
      skippedMissing += 1
      continue
    }

    const age = fullYearsAt(birth, death)
    if (age < 0) {
      skippedPartial += 1
      continue
    }

    bands[bandOf(age)] += 1
    counted += 1
  }

  return { bands, counted, skippedMissing, skippedPartial }
}
