/**
 * Given name trends per birth decade (v311 phase i): pure module for the
 * Stemmagraph demographic series, VISION-stemmagraph pillar. Anchor:
 * magicsunday/webtrees-statistics GivenNameTrendsRepository::countByDecade.
 * No server/ imports, no prisma, no fetch, no network: a pure transformation
 * of the member array into numbers.
 *
 * Contract: computeGivenNameTrends(members, opts?) counts given-name
 * frequency per birth decade. The given name = the first token of givenName,
 * lowercased, punctuation removed, with the @P.N. placeholder token guarded
 * and empty results dropped. One person contributes at most one token so a
 * duplicated name counts once.
 *
 * Strict birthDate parsing YYYY-MM-DD pattern v301: a calendar-invalid date
 * (including leap years) or a wrong format THROWS an Error. Decade keys
 * "1970s" etc = floor(year/10)*10.
 *
 * names are ordered by total count DESC, tie alphabetical ASC, truncated to
 * topN (default 10, clamped to the range 1 to 50). decades are in
 * chronological ASC order. series only holds the selected names with
 * countsByDecade complete across all decades, and a pair without data is
 * valued 0 explicitly. totalNames = number of unique valid names BEFORE the
 * topN truncation.
 *
 * Fully deterministic: no randomness, no system clock on the data path, input
 * order does not affect the result (aggregation per key, then total and
 * alphabetical sorting).
 */

export interface NameTrendMember {
  birthDate: string
  givenName: string
}

export interface NameDecadeCell {
  name: string
  decade: string
  count: number
}

export interface NameTrendsResult {
  names: string[]
  decades: string[]
  series: Array<{ name: string, countsByDecade: Record<string, number> }>
  totalNames: number
}

export interface GivenNameTrendsOptions {
  /** Number of top names in the output. Default 10, clamped to the range 1 to 50. */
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

function parseStrictIsoDate(raw: string): number {
  if (typeof raw !== 'string' || !DATE_PATTERN.test(raw)) {
    throw new Error(`Invalid birthDate format: ${JSON.stringify(raw)}, expected strict YYYY-MM-DD`)
  }
  const year = Number(raw.slice(0, 4))
  const month = Number(raw.slice(5, 7))
  const day = Number(raw.slice(8, 10))
  const monthValid = month >= 1 && month <= 12
  const dayValid = day >= 1 && day <= daysInMonth(year, month)
  if (!monthValid || !dayValid) {
    throw new Error(`Invalid calendar birthDate: ${raw}`)
  }
  return year
}

/**
 * Extract the given-name token of one person. First token of the whitespace
 * split, lowercased, punctuation removed. Guard: a @P.N. placeholder token
 * (starting with @) and an empty result are dropped (null). Dedupe per person
 * happens naturally: one person contributes at most one token.
 */
function extractGivenToken(raw: string): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (trimmed.length === 0) return null
  const firstToken = trimmed.split(/\s+/)[0]
  if (firstToken.startsWith('@')) return null
  const cleaned = firstToken.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  if (cleaned.length === 0) return null
  return cleaned
}

function clampTopN(raw: number | undefined): number {
  const value = typeof raw === 'number' && Number.isFinite(raw) ? Math.floor(raw) : DEFAULT_TOP_N
  if (value < MIN_TOP_N) return MIN_TOP_N
  if (value > MAX_TOP_N) return MAX_TOP_N
  return value
}

export function computeGivenNameTrends(
  members: NameTrendMember[],
  opts?: GivenNameTrendsOptions,
): NameTrendsResult {
  const topN = clampTopN(opts?.topN)

  // count per name plus decade pair; totals per name.
  const pairCounts = new Map<string, Map<string, number>>()
  for (const member of members) {
    const token = extractGivenToken(member.givenName)
    if (token === null) continue
    const year = parseStrictIsoDate(member.birthDate)
    const decadeStart = Math.floor(year / 10) * 10
    const decadeKey = `${decadeStart}s`
    let byDecade = pairCounts.get(token)
    if (!byDecade) {
      byDecade = new Map()
      pairCounts.set(token, byDecade)
    }
    byDecade.set(decadeKey, (byDecade.get(decadeKey) ?? 0) + 1)
  }

  // Decades in chronological ASC order by the numeric start of the decade.
  const decadeSet = new Set<string>()
  for (const byDecade of pairCounts.values()) {
    for (const decadeKey of byDecade.keys()) decadeSet.add(decadeKey)
  }
  const decades = Array.from(decadeSet).sort(
    (a, b) => Number(a.slice(0, -1)) - Number(b.slice(0, -1)),
  )

  // Names ordered by total count DESC, tie alphabetical ASC.
  const totals = new Map<string, number>()
  for (const [name, byDecade] of pairCounts) {
    let total = 0
    for (const count of byDecade.values()) total += count
    totals.set(name, total)
  }
  const allNames = Array.from(totals.keys()).sort((a, b) => {
    const diff = (totals.get(b) ?? 0) - (totals.get(a) ?? 0)
    if (diff !== 0) return diff
    return a < b ? -1 : a > b ? 1 : 0
  })

  const totalNames = allNames.length
  const names = allNames.slice(0, topN)

  const series = names.map((name) => {
    const byDecade = pairCounts.get(name) ?? new Map<string, number>()
    const countsByDecade: Record<string, number> = {}
    for (const decadeKey of decades) {
      countsByDecade[decadeKey] = byDecade.get(decadeKey) ?? 0
    }
    return { name, countsByDecade }
  })

  return { names, decades, series, totalNames }
}
