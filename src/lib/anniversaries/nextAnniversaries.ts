/**
 * Next anniversaries (v387, haul reminder): PURE module for the combined reminder
 * list of one family tree: living members' birthdays and living couples'
 * wedding anniversaries sorted into a single sequence.
 * A sibling of src/lib/stats/upcoming-birthdays.ts (v273) and
 * src/lib/stats/upcoming-anniversaries.ts (v275), used by the
 * GET /api/v1/trees/:treeId/reminders/upcoming endpoint and the Reminders section
 * of the weekly digest.
 *
 * No server/ imports, no prisma, no fetch, no network:
 * purely transforms an input array into a sorted array.
 *
 * Contract: computeNextAnniversaries(items, now, days) accepts an array of
 * { kind, refId, displayName, date }, kind 'birthday', 'wedding', or
 * 'haul' (v393: annual death anniversary of members who have died;
 * the effective date is haulOverrideDate when filled, otherwise deathDate;
 * filtering is done in the route/caller),
 * now is a Date or a { y, m, d } component (time injection for
 * test determinism), and days is the window width. Output array
 * { kind, refId, displayName, date, nextDate, daysUntil, yearsCompleted }
 * sorted ascending by daysUntil, tie-broken by the older date first, then by
 * refId alphabetically.
 *
 * Caller assumptions: isAlive filtering (both the member and both partners)
 * and mirrored-couple dedupe are done in the route/caller. Broken dates
 * are SKIPPED (excluded) in this module, with a strict YYYY-MM-DD parser in the
 * src/lib/stats/living-stats.ts pattern: full 4-2-2 digit pattern, Gregorian
 * calendar validation (leap years correct), with no loose fallback.
 *
 * Date semantics: exactly the query day means daysUntil 0 and it still
 * appears in the result; nextDate is computed purely on the calendar via Date.UTC (no
 * local getDate, free of timezone offsets). 29 Feb in a non-leap query year
 * is commemorated on 1 Mar. The window is inclusive [0..days];
 * the business range 1 to 365 is validated in the route.
 *
 * Deterministic: no randomness, no hidden clock in the data path
 * (now is explicit), input order does not change output order.
 */

export type NextAnniversaryKind = 'birthday' | 'wedding' | 'haul'

export interface NextAnniversaryInput {
  /** 'birthday' is a living member's birthday, 'wedding' is a living couple's wedding anniversary, 'haul' is the annual death anniversary of a deceased member (v393). */
  kind: NextAnniversaryKind
  /** personId for birthday, pairId for wedding (stable for tie-break). */
  refId: string
  /** Render-ready display name: a single name or 'Name A & Name B'. */
  displayName: string
  /** Source date YYYY-MM-DD (birth or marriage). */
  date: string
}

export interface NextAnniversaryNow {
  y: number
  m: number
  d: number
}

export interface NextAnniversaryEntry {
  kind: NextAnniversaryKind
  refId: string
  displayName: string
  /** Source date as-is (YYYY-MM-DD), not a normalized result. */
  date: string
  /** The next anniversary date, YYYY-MM-DD format (pure calendar). */
  nextDate: string
  /** Days until that anniversary; 0 means exactly the query day. */
  daysUntil: number
  /** Whole years reached at that anniversary (age / years married / years since death). */
  yearsCompleted: number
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

/** Local strict parser: YYYY-MM-DD, 4-digit year, Gregorian calendar. */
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

/** Calendar components from a Date in UTC so timezone offsets do not matter. */
function utcYmd(date: Date): Ymd {
  return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() }
}

/** Whole-day difference between two calendar dates via pure Date.UTC. */
function daysBetween(a: Ymd, b: Ymd): number {
  const msA = Date.UTC(a.y, a.m - 1, a.d)
  const msB = Date.UTC(b.y, b.m - 1, b.d)
  return Math.round((msB - msA) / 86_400_000)
}

/**
 * The next anniversary date for a single source date: the anniversary in the
 * query year; when it has already passed (or 29 Feb without a 29 Feb in a
 * non-leap query year), shift to the next year adjusting
 * 29 Feb to 1 Mar.
 */
function nextOccurrence(source: Ymd, ref: Ymd): Ymd {
  let candidate = { y: ref.y, m: source.m, d: source.d }
  if (candidate.m === 2 && candidate.d === 29 && !isLeapYear(candidate.y)) {
    candidate = { y: candidate.y, m: 3, d: 1 }
  }
  if (daysBetween(ref, candidate) < 0) {
    const nextY = ref.y + 1
    candidate = { y: nextY, m: source.m, d: source.d }
    if (candidate.m === 2 && candidate.d === 29 && !isLeapYear(candidate.y)) {
      candidate = { y: nextY, m: 3, d: 1 }
    }
  }
  return candidate
}

export function computeNextAnniversaries(
  items: NextAnniversaryInput[],
  now: Date | NextAnniversaryNow,
  days: number,
): NextAnniversaryEntry[] {
  const ref = now instanceof Date ? utcYmd(now) : now
  const out: NextAnniversaryEntry[] = []

  for (const item of items) {
    const source = parseAnniversaryYmd(item.date)
    if (source === null) continue

    const candidate = nextOccurrence(source, ref)
    const daysUntil = daysBetween(ref, candidate)
    if (daysUntil < 0 || daysUntil > days) continue

    out.push({
      kind: item.kind,
      refId: item.refId,
      displayName: item.displayName,
      date: item.date,
      nextDate: formatYmd(candidate),
      yearsCompleted: candidate.y - source.y,
      daysUntil,
    })
  }

  out.sort((a, b) => {
    if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil
    if (a.date !== b.date) return a.date < b.date ? -1 : 1
    if (a.refId !== b.refId) return a.refId < b.refId ? -1 : 1
    return 0
  })
  return out
}
