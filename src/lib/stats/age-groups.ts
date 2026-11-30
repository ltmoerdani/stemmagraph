/**
 * UN age groups (v269 phase i): pure module for the standard UN age-group
 * partition over living member data, pillar 2 of VISION-stemmagraph. No
 * server/ imports, no prisma, no fetch, no network: a pure transformation of
 * the member array into numbers.
 *
 * Exact UN standard thresholds (verified wake 17 Oct 2026 via two open
 * references): dependents 0-14 years, working-age 15-64 years, 65 years and
 * above. References: World Bank indicators SP.POP.DPND and SP.POP.DPND.OL
 * (official metadata, UN Population Division WPP data source), the public
 * Dependency_ratio article pointing to esa.un.org/unpd/wpp.
 *
 * Contract: computeAgeGroupsPBB(members) follows the required signature; the
 * second parameter now is optional (defaults to the system clock) so
 * single-argument calls stay valid. Injecting now is used by tests for full
 * determinism.
 *
 * Local date parsing: strict YYYY-MM-DD with a 4-digit year and calendar
 * validation (month 01-12, day within the Gregorian month length including
 * leap years). The small local parser is reused from living-stats.ts (v267)
 * because the existing util does not fit this shape; zero new dependencies.
 *
 * Output semantics:
 *   ONLY LIVING members with a parseable birthDate enter a group. Deceased
 *   members, birthDate parse failures, and negative age (birth in the future)
 *   leave every group. A value is never negative. Age = full years
 *   (anniversary not yet passed: minus 1).
 *
 * Deterministic: no randomness, no hidden clock on the data path (now is
 * explicit when injected), input order does not change the result.
 */

export interface AgeGroupsMember {
  birthDate: string
  isAlive: boolean
}

export const AGE_GROUPS_PBB = ['children-0-14', 'adults-15-64', 'seniors-65+'] as const

export type AgeGroupKey = (typeof AGE_GROUPS_PBB)[number]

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

function emptyGroups(): Record<AgeGroupKey, number> {
  return { 'children-0-14': 0, 'adults-15-64': 0, 'seniors-65+': 0 }
}

function groupForAge(age: number): AgeGroupKey | null {
  if (age < 0) return null
  if (age <= 14) return 'children-0-14'
  if (age <= 64) return 'adults-15-64'
  return 'seniors-65+'
}

export function computeAgeGroupsPBB(
  members: AgeGroupsMember[],
  now: Date = new Date(),
): Record<AgeGroupKey, number> {
  const ref = utcYmd(now)
  const groups = emptyGroups()

  for (const member of members) {
    if (!member.isAlive) continue
    const birth = parseLocalYmd(member.birthDate)
    if (birth === null) continue
    const key = groupForAge(fullYears(birth, ref))
    if (key !== null) groups[key] += 1
  }

  return groups
}
