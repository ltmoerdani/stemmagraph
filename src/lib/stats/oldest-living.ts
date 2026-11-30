/**
 * Oldest living (v301 phase i, pure module): ranking of the oldest living
 * members by full year age, anniversary-aware.
 *
 * No external imports, no import from other src modules, no side effects: a
 * pure transformation of the input array into a deterministic sorted array.
 * The query time is injected via the now parameter (the default new Date() is
 * evaluated once at the start of the call) for test determinism.
 *
 * Strict YYYY-MM-DD parser pattern from src/lib/stats/living-stats.ts: 4-2-2
 * digit pattern, Gregorian calendar validation including leap years
 * (2026-02-30 rejected), leading and trailing trim, no fallback to other
 * formats.
 *
 * Candidates: isAlive true AND a valid parseable birthDate. Age = full years:
 * year(now) minus year(birth), minus 1 when the birthday has not passed in
 * the query year (compare month then day). A birthday exactly on the query
 * day counts as the new age. The now components are extracted with UTC
 * accessors so there is no timezone offset, consistent with the other
 * statistics modules here.
 *
 * Order: ageYears DESC, tie birthDate ASC (older birth first), then
 * lexicographic id ASC. topN defaults to 10; topN <= 0 yields an empty array;
 * topN truncates the result. UI wiring and i18n labels follow in PHASE II.
 */

export interface OldestLivingMember {
  id: string
  /** Birth date YYYY-MM-DD; null means unknown and is excluded. */
  birthDate: string | null
  isAlive: boolean
}

export interface OldestLivingEntry {
  id: string
  /** Full year age at the query date (anniversary-aware). */
  ageYears: number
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
function parseBirthYmd(input: string | null | undefined): Ymd | null {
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

/** Full year age at the query day; a birthday on that exact day = new age. */
function ageOn(birth: Ymd, now: Ymd): number {
  let age = now.y - birth.y
  const birthdayPassed = birth.m < now.m || (birth.m === now.m && birth.d <= now.d)
  if (!birthdayPassed) age -= 1
  return age
}

export function computeOldestLiving(
  members: OldestLivingMember[],
  topN: number = 10,
  now: Date = new Date(),
): OldestLivingEntry[] {
  if (topN <= 0) return []
  const nowYmd: Ymd = {
    y: now.getUTCFullYear(),
    m: now.getUTCMonth() + 1,
    d: now.getUTCDate(),
  }
  const ranked: Array<{ id: string; birth: Ymd; ageYears: number }> = []
  for (const member of members) {
    if (!member.isAlive) continue
    const birth = parseBirthYmd(member.birthDate)
    if (!birth) continue
    ranked.push({ id: member.id, birth, ageYears: ageOn(birth, nowYmd) })
  }
  ranked.sort((a, b) => {
    if (a.ageYears !== b.ageYears) return b.ageYears - a.ageYears
    if (a.birth.y !== b.birth.y) return a.birth.y - b.birth.y
    if (a.birth.m !== b.birth.m) return a.birth.m - b.birth.m
    if (a.birth.d !== b.birth.d) return a.birth.d - b.birth.d
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
  return ranked.slice(0, topN).map((entry) => ({ id: entry.id, ageYears: entry.ageYears }))
}
