/**
 * Upcoming birthdays (v273 phase i, read-only endpoint): pure module for the
 * list of upcoming birthdays, pillar 2 of VISION-stemmagraph. No server/
 * imports, no prisma, no fetch, no network: a pure transformation of the
 * input array into a sorted array.
 *
 * Contract: computeUpcomingBirthdays(members, now, days) accepts an array of
 * members { personId, displayName, birthDate }, now as a Date or { y, m, d }
 * components (time injection for test determinism), and days as the window
 * width. Output array { personId, displayName, birthDate, nextBirthday,
 * daysUntil, turningAge } sorted ascending by daysUntil, tie-break
 * displayName alphabetically.
 *
 * Caller assumption: only living (isAlive) members are sent; the module does
 * not receive isAlive. A broken birthDate is SKIPPED (excluded) in this
 * module, strict YYYY-MM-DD parser pattern from
 * src/lib/stats/living-stats.ts: full 4-2-2 digit pattern, Gregorian calendar
 * validation (leap years correct), no loose fallback.
 *
 * Date semantics: a birthday exactly on the query day = daysUntil 0 and it
 * still enters the result; nextBirthday is computed on a pure calendar basis
 * via Date.UTC (no local getDate, no timezone offset). A 29 Feb birth in a
 * non-leap query year is observed on 1 Mar. The window is inclusive
 * [0..days]; the business range 1 to 365 is validated in the route.
 *
 * Deterministic: no randomness, no hidden clock on the data path (now is
 * explicit), input order does not change the output order.
 */

export interface UpcomingBirthdayInput {
  personId: string
  displayName: string
  birthDate: string
}

export interface UpcomingBirthdayNow {
  y: number
  m: number
  d: number
}

export interface UpcomingBirthdayEntry {
  personId: string
  displayName: string
  birthDate: string
  /** The next birthday date, YYYY-MM-DD format (pure calendar). */
  nextBirthday: string
  /** Days until the next birthday; 0 means exactly on the query day. */
  daysUntil: number
  /** The age reached on that birthday (full years). */
  turningAge: number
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
export function parseBirthdayYmd(input: string | null | undefined): Ymd | null {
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

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}

function formatYmd(v: Ymd): string {
  return `${String(v.y).padStart(4, '0')}-${pad2(v.m)}-${pad2(v.d)}`
}

/** Calendar components from a Date in UTC so there is no timezone offset. */
function utcYmd(date: Date): Ymd {
  return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() }
}

/** Full day difference between two calendar dates via pure Date.UTC. */
function daysBetween(a: Ymd, b: Ymd): number {
  const msA = Date.UTC(a.y, a.m - 1, a.d)
  const msB = Date.UTC(b.y, b.m - 1, b.d)
  return Math.round((msB - msA) / 86_400_000)
}

export function computeUpcomingBirthdays(
  members: UpcomingBirthdayInput[],
  now: Date | UpcomingBirthdayNow,
  days: number,
): UpcomingBirthdayEntry[] {
  const ref = now instanceof Date ? utcYmd(now) : now
  const out: UpcomingBirthdayEntry[] = []

  for (const member of members) {
    const birth = parseBirthdayYmd(member.birthDate)
    if (birth === null) continue

    // The next birthday: the anniversary in the query year; when it has
    // already passed (or 29 Feb with no 29 Feb in a non-leap query year),
    // shift to the following year with a 1 Mar adjustment for a 29 Feb birth.
    let candidate = { y: ref.y, m: birth.m, d: birth.d }
    if (candidate.m === 2 && candidate.d === 29 && !isLeapYear(candidate.y)) {
      candidate = { y: candidate.y, m: 3, d: 1 }
    }
    if (daysBetween(ref, candidate) < 0) {
      const nextY = ref.y + 1
      candidate = { y: nextY, m: birth.m, d: birth.d }
      if (candidate.m === 2 && candidate.d === 29 && !isLeapYear(candidate.y)) {
        candidate = { y: nextY, m: 3, d: 1 }
      }
    }

    const daysUntil = daysBetween(ref, candidate)
    if (daysUntil < 0 || daysUntil > days) continue

    out.push({
      personId: member.personId,
      displayName: member.displayName,
      birthDate: member.birthDate,
      nextBirthday: formatYmd(candidate),
      turningAge: candidate.y - birth.y,
      daysUntil,
    })
  }

  out.sort((a, b) => {
    if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil
    if (a.displayName !== b.displayName) return a.displayName < b.displayName ? -1 : 1
    return 0
  })
  return out
}
