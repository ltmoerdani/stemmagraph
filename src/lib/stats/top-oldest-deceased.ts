/**
 * Top oldest deceased (v368 phase i, pure module): ranking of deceased
 * members by age at death, oldest first, Top-N.
 *
 * No external imports, no import from other src modules, no side effects: a
 * pure transformation of the input array into a deterministic sorted array.
 * No now parameter is needed because the birth-death range is self-contained.
 *
 * Strict YYYY-MM-DD parser pattern from src/lib/stats/oldest-living.ts
 * (mirror): 4-2-2 digit pattern, Gregorian calendar validation including leap
 * years (1900-02-29 rejected, 2000-02-29 valid), leading and trailing trim,
 * no fallback to other formats.
 *
 * Candidates: isAlive false AND a valid parseable birthDate AND a valid
 * parseable deathDate. Entries with a null date, a wrong format, or an
 * invalid calendar date are EXCLUDED without throwing, consistent with
 * pattern v301.
 *
 * Age at death = full years anniversary-aware between birth and death:
 * death.y minus birth.y, minus 1 when the birthday has not been reached on
 * the death date; a birthday exactly on the death date counts as the new age.
 * Date components are read from the local parser result (not from Date), so
 * there is no timezone dependency.
 *
 * Order: ageYears DESC, tie birthDate ASC (older birth first), then
 * lexicographic id ASC. topN defaults to 10; topN <= 0 yields an empty array;
 * topN truncates the result. UI wiring and i18n labels follow in PHASE II.
 */

export interface DeceasedMember {
  id: string
  /** Birth date YYYY-MM-DD; null means unknown and is excluded. */
  birthDate: string | null
  /** Death date YYYY-MM-DD; null means unknown and is excluded. */
  deathDate: string | null
  isAlive: boolean
}

export interface OldestDeceasedEntry {
  id: string
  /** Full year age on the death date (anniversary-aware). */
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
function parseYmd(input: string | null | undefined): Ymd | null {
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

/** Full year age on the death date; a birthday on that exact day = new age. */
function ageAtDeath(birth: Ymd, death: Ymd): number {
  let age = death.y - birth.y
  const birthdayPassed = birth.m < death.m || (birth.m === death.m && birth.d <= death.d)
  if (!birthdayPassed) age -= 1
  return age
}

export function computeTopOldestDeceased(
  members: DeceasedMember[],
  topN: number = 10,
): OldestDeceasedEntry[] {
  if (topN <= 0) return []
  const ranked: Array<{ id: string; birth: Ymd; ageYears: number }> = []
  for (const member of members) {
    if (member.isAlive) continue
    const birth = parseYmd(member.birthDate)
    if (!birth) continue
    const death = parseYmd(member.deathDate)
    if (!death) continue
    ranked.push({ id: member.id, birth, ageYears: ageAtDeath(birth, death) })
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
