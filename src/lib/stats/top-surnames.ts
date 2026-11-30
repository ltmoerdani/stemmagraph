/**
 * Top clan-name (marga) frequencies (v363 phase i): pure module for the
 * Stemmagraph demographic series, VISION-stemmagraph pillar. Throughout this
 * module marga means clan name. Anchor: magicsunday/webtrees-statistics
 * TopSurnamesRepository, the same module family as the already merged
 * given-name-trends v311. No server/ imports, no prisma, no fetch, no I/O: a
 * pure transformation of the member array.
 *
 * Contract: computeTopSurnames(members, opts?) counts normalized marga (clan
 * name) frequency plus an aggregate decade window. One entry PER PERSON { birthDate,
 * surname }. Surname normalization: trim, lowercase, accents stripped (NFD
 * normalize, strip the Mn range), punctuation removed. Guard: the @P.N.
 * placeholder (starting with @) and an empty result are dropped without
 * error, so that person leaves the frequency count.
 *
 * Strict birthDate parsing YYYY-MM-DD pattern v311: a wrong format or a
 * calendar-invalid date (including 29 Feb in a non-leap year) THROWS an Error
 * prefixed with 'top-surnames'. birthDate is MANDATORY.
 *
 * Output: surnames ordered count DESC, tie alphabetical ASC, truncated to
 * topN (default 10, clamp 1 to 50). totalSurnames = number of unique valid
 * marga BEFORE truncation. window = the decade with the highest aggregate
 * marga frequency (floor(year/10)*10, label '1970s'), a tie goes to the
 * earlier decade, null when there is no valid entry.
 *
 * Fully deterministic: no randomness, no system clock on the data path, input
 * order does not affect the result (Map aggregation per key then explicit
 * sorting, including window candidates sorted by decade ASC before the max
 * selection so a tie always falls to the earliest decade).
 */

export interface SurnameMember {
  birthDate: string
  surname: string
}

export interface SurnameEntry {
  surname: string
  count: number
}

export interface TopSurnamesResult {
  surnames: SurnameEntry[]
  totalSurnames: number
  window: { decade: string, count: number } | null
}

export interface TopSurnamesOptions {
  /** Number of top marga (clan names) in the output. Default 10, clamped to the range 1 to 50. */
  topN?: number
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const DEFAULT_TOP_N = 10
const MIN_TOP_N = 1
const MAX_TOP_N = 50

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInMonth(year: number, month: number): number {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (month === 2 && isLeapYear(year)) return 29
  return lengths[month - 1]
}

function parseStrictIsoDate(raw: unknown): number {
  if (typeof raw !== 'string' || !DATE_PATTERN.test(raw)) {
    throw new Error(`top-surnames: invalid birthDate format: ${JSON.stringify(raw)}, expected strict YYYY-MM-DD`)
  }
  const year = Number(raw.slice(0, 4))
  const month = Number(raw.slice(5, 7))
  const day = Number(raw.slice(8, 10))
  const monthValid = month >= 1 && month <= 12
  const dayValid = day >= 1 && day <= daysInMonth(year, month)
  if (!monthValid || !dayValid) {
    throw new Error(`top-surnames: invalid calendar birthDate: ${raw}`)
  }
  return year
}

/**
 * Normalize one surname: trim, @P.N. placeholder guard (starting with @),
 * accents stripped via NFD plus the Mn range strip, lowercase, punctuation
 * removed. An empty result is dropped (null) without error.
 */
function normalizeSurname(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (trimmed.length === 0) return null
  if (trimmed.startsWith('@')) return null
  const noAccent = trimmed.normalize('NFD').replace(/\p{M}/gu, '')
  const cleaned = noAccent.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  if (cleaned.length === 0) return null
  return cleaned
}

function clampTopN(raw: number | undefined): number {
  const value = typeof raw === 'number' && Number.isFinite(raw) ? Math.floor(raw) : DEFAULT_TOP_N
  if (value < MIN_TOP_N) return MIN_TOP_N
  if (value > MAX_TOP_N) return MAX_TOP_N
  return value
}

export function computeTopSurnames(
  members: SurnameMember[],
  opts?: TopSurnamesOptions,
): TopSurnamesResult {
  const topN = clampTopN(opts?.topN)

  const surnameCounts = new Map<string, number>()
  const decadeCounts = new Map<number, number>()
  for (const member of members) {
    const surname = normalizeSurname(member.surname)
    if (surname === null) continue
    const year = parseStrictIsoDate(member.birthDate)
    surnameCounts.set(surname, (surnameCounts.get(surname) ?? 0) + 1)
    const decadeStart = Math.floor(year / 10) * 10
    decadeCounts.set(decadeStart, (decadeCounts.get(decadeStart) ?? 0) + 1)
  }

  const allSurnames = Array.from(surnameCounts.keys()).sort((a, b) => {
    const diff = (surnameCounts.get(b) ?? 0) - (surnameCounts.get(a) ?? 0)
    if (diff !== 0) return diff
    return a < b ? -1 : a > b ? 1 : 0
  })
  const surnames = allSurnames.slice(0, topN).map(surname => ({
    surname,
    count: surnameCounts.get(surname) ?? 0,
  }))

  // The aggregate decade window with the highest count. Candidates are sorted by decade ASC first,
  // then a strict greater-than: a count tie always falls to the earlier decade,
  // independent of input order (deterministic).
  let window: TopSurnamesResult['window'] = null
  const decadeCandidates = Array.from(decadeCounts.entries()).sort((a, b) => a[0] - b[0])
  for (const [decadeStart, count] of decadeCandidates) {
    if (window === null || count > window.count) {
      window = { decade: `${decadeStart}s`, count }
    }
  }

  return { surnames, totalSurnames: allSurnames.length, window }
}
