/**
 * Upcoming wedding anniversaries (v275 phase i, read-only endpoint): pure
 * module for the list of upcoming wedding anniversaries, sibling of the
 * upcoming-birthdays.ts module (v273). No server/ imports, no prisma, no
 * fetch, no network: a pure transformation of the input array into a sorted
 * array.
 *
 * Contract: computeUpcomingAnniversaries(pairs, now, days) accepts an array
 * of pairs { pairId, partnerNames, marriageDate }, now as a Date or { y, m, d
 * } components (time injection for test determinism), and days as the window
 * width. Output array { pairId, partnerNames, marriageDate, nextAnniversary,
 * daysUntil, yearsMarried } sorted ascending by daysUntil, tie-break the
 * older marriageDate first, then pairId alphabetically.
 *
 * Caller assumption: only LIVING couples are sent; mirror-pair dedupe and the
 * isAlive filter are done in the route. A broken marriageDate is SKIPPED
 * (excluded) in this module, strict YYYY-MM-DD parser pattern from
 * src/lib/stats/living-stats.ts: full 4-2-2 digit pattern, Gregorian calendar
 * validation (leap years correct), no loose fallback.
 *
 * Date semantics: an anniversary exactly on the query day = daysUntil 0 and
 * it still enters the result; nextAnniversary is computed on a pure calendar
 * basis via Date.UTC (no local getDate, no timezone offset). A 29 Feb
 * marriage in a non-leap query year is observed on 1 Mar. The window is
 * inclusive [0..days]; the business range 1 to 365 is validated in the route.
 *
 * Deterministic: no randomness, no hidden clock on the data path (now is
 * explicit), input order does not change the output order.
 */

export interface UpcomingAnniversaryInput {
  pairId: string
  partnerNames: [string, string]
  marriageDate: string
}

export interface UpcomingAnniversaryNow {
  y: number
  m: number
  d: number
}

export interface UpcomingAnniversaryEntry {
  pairId: string
  partnerNames: [string, string]
  marriageDate: string
  /** The next anniversary date, YYYY-MM-DD format (pure calendar). */
  nextAnniversary: string
  /** Days until the next anniversary; 0 means exactly on the query day. */
  daysUntil: number
  /** Full wedding years reached on that anniversary. */
  yearsMarried: number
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
export function parseAnniversaryYmd(input: string | null | undefined): Ymd | null {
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

export function computeUpcomingAnniversaries(
  pairs: UpcomingAnniversaryInput[],
  now: Date | UpcomingAnniversaryNow,
  days: number,
): UpcomingAnniversaryEntry[] {
  const ref = now instanceof Date ? utcYmd(now) : now
  const out: UpcomingAnniversaryEntry[] = []

  for (const pair of pairs) {
    const marriage = parseAnniversaryYmd(pair.marriageDate)
    if (marriage === null) continue

    // The next wedding anniversary: the anniversary in the query year; when
    // it has already passed (or 29 Feb with no 29 Feb in a non-leap query
    // year), shift to the following year with a 1 Mar adjustment for 29 Feb.
    let candidate = { y: ref.y, m: marriage.m, d: marriage.d }
    if (candidate.m === 2 && candidate.d === 29 && !isLeapYear(candidate.y)) {
      candidate = { y: candidate.y, m: 3, d: 1 }
    }
    if (daysBetween(ref, candidate) < 0) {
      const nextY = ref.y + 1
      candidate = { y: nextY, m: marriage.m, d: marriage.d }
      if (candidate.m === 2 && candidate.d === 29 && !isLeapYear(candidate.y)) {
        candidate = { y: nextY, m: 3, d: 1 }
      }
    }

    const daysUntil = daysBetween(ref, candidate)
    if (daysUntil < 0 || daysUntil > days) continue

    out.push({
      pairId: pair.pairId,
      partnerNames: pair.partnerNames,
      marriageDate: pair.marriageDate,
      nextAnniversary: formatYmd(candidate),
      yearsMarried: candidate.y - marriage.y,
      daysUntil,
    })
  }

  out.sort((a, b) => {
    if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil
    if (a.marriageDate !== b.marriageDate) return a.marriageDate < b.marriageDate ? -1 : 1
    if (a.pairId !== b.pairId) return a.pairId < b.pairId ? -1 : 1
    return 0
  })
  return out
}
