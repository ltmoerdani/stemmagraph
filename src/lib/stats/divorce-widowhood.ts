/**
 * Divorce cohort rate and widowhood interval (v325 phase i): pure module for
 * family demographic statistics, pillar 2 of VISION-stemmagraph. Anchor:
 * webtrees-statistics Family tab cards divorce cohort rate and widowhood
 * interval (README line 139). Sibling of marriage-age.ts (v280) and
 * marriage-months.ts (v283).
 *
 * PART 1 (divorce cohort rate): decade cohort from the EXACT marriage year,
 * dec = floor(year/10)*10, label "1950s". Denominator = every union with an
 * EXACT marriageDate in that decade regardless of final status; numerator =
 * unions that also have an EXACT divorceDate. ratePct =
 * numerator/denominator*100 rounded to 1 decimal.
 *
 * PART 2 (widowhood interval): union paired with exactly 2 spouses, both with
 * an EXACT deathDate and different sex (one M one F). Interval = full years
 * between the earlier death and the spouse's death, computed from the
 * year-month-day tuple difference (anniversary not yet reached: subtract 1),
 * absolute value. The interval belongs to the survivor's sex (the one who
 * died first). Exactly equal death dates: the pair is DROPPED because which
 * one died first is not deterministic.
 *
 * Strict parser (pattern v308-v324): parseFamilyUnions THROWS an Error with
 * the field name and index on a malformed payload, WITHOUT a silent filter at
 * the parser level.
 *
 * Deterministic: no system clock, no randomness, aggregation per key (decade,
 * sex) so input order does not change the output.
 */

/** Structured date in the style of the PartialDate column (the relevant subset). */
export interface StdDate {
  /** "EXACT" for a definite date; any other kind is equivalent to null in the count. */
  dateKind: string
  yearStart: number | null
  monthStart: number | null
  dayStart: number | null
}

export interface FamilyUnionSpouse {
  id: string
  sex: 'M' | 'F'
  deathDate: StdDate | null
}

export interface FamilyUnionInput {
  unionId: string
  marriageDate: StdDate | null
  divorceDate: StdDate | null
  spouses: FamilyUnionSpouse[]
}

export interface DivorceDecadeRow {
  decadeStart: number
  label: string
  denominator: number
  divorces: number
  ratePct: number
}

export interface WidowhoodSurvivorRow {
  sex: 'M' | 'F'
  count: number
  /** Median interval in full years, rounded to 1 decimal; null when there is none. */
  medianYears: number | null
  /** Intervals sorted ascending. */
  intervals: number[]
}

export interface DivorceWidowhoodPayload {
  decades: DivorceDecadeRow[]
  widowhood: { survivors: WidowhoodSurvivorRow[] }
  totalUnions: number
  exactMarriages: number
  divorces: number
  widowhoodPairs: number
}

interface Ymd {
  y: number
  m: number
  d: number
}

/**
 * EXACT date with complete calendar components. A dateKind other than EXACT,
 * or a null component, yields null (marriage-age pattern v280).
 */
function exactYmd(date: StdDate | null): Ymd | null {
  if (date === null) return null
  if (date.dateKind !== 'EXACT') return null
  const { yearStart, monthStart, dayStart } = date
  if (yearStart === null || monthStart === null || dayStart === null) return null
  return { y: yearStart, m: monthStart, d: dayStart }
}

/** Calendar tuple comparison: -1 when a is earlier, 1 when a is later, 0 when equal. */
function compareYmd(a: Ymd, b: Ymd): number {
  if (a.y !== b.y) return a.y < b.y ? -1 : 1
  if (a.m !== b.m) return a.m < b.m ? -1 : 1
  if (a.d !== b.d) return a.d < b.d ? -1 : 1
  return 0
}

/**
 * Full years from -> to (living-stats pattern v267): when the anniversary has
 * not yet been reached at date to, the result is reduced by 1.
 */
function fullYears(from: Ymd, to: Ymd): number {
  let years = to.y - from.y
  if (to.m < from.m || (to.m === from.m && to.d < from.d)) years -= 1
  return years
}

/** Validate one StdDate object; throw an Error with the field path. */
function assertStdDate(raw: unknown, path: string): StdDate {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`${path}: not an object or null`)
  }
  const rec = raw as Record<string, unknown>
  if (rec.dateKind === undefined) {
    throw new Error(`${path}.dateKind: missing`)
  }
  if (typeof rec.dateKind !== 'string') {
    throw new Error(`${path}.dateKind: not a string`)
  }
  const out: StdDate = { dateKind: rec.dateKind, yearStart: null, monthStart: null, dayStart: null }
  for (const field of ['yearStart', 'monthStart', 'dayStart'] as const) {
    const value = rec[field]
    if (value === undefined) {
      throw new Error(`${path}.${field}: missing`)
    }
    if (value !== null && typeof value !== 'number') {
      throw new Error(`${path}.${field}: must be a number or null`)
    }
    out[field] = value
  }
  return out
}

/** Validate one spouse; throw an Error with the union and spouse index. */
function assertSpouse(raw: unknown, ui: number, si: number): FamilyUnionSpouse {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`unions[${ui}].spouses[${si}]: not an object`)
  }
  const rec = raw as Record<string, unknown>
  if (rec.id === undefined) {
    throw new Error(`unions[${ui}].spouses[${si}].id: missing`)
  }
  if (typeof rec.id !== 'string') {
    throw new Error(`unions[${ui}].spouses[${si}].id: not a string`)
  }
  if (rec.sex !== 'M' && rec.sex !== 'F') {
    throw new Error(`unions[${ui}].spouses[${si}].sex: not M or F`)
  }
  return {
    id: rec.id,
    sex: rec.sex,
    deathDate: rec.deathDate === null ? null : assertStdDate(rec.deathDate, `unions[${ui}].spouses[${si}].deathDate`),
  }
}

/** Validate one union; throw an Error with the index and field name. */
function assertUnion(raw: unknown, index: number): FamilyUnionInput {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`unions[${index}]: not an object`)
  }
  const rec = raw as Record<string, unknown>
  if (rec.unionId === undefined) {
    throw new Error(`unions[${index}].unionId: missing`)
  }
  if (typeof rec.unionId !== 'string') {
    throw new Error(`unions[${index}].unionId: not a string`)
  }
  if (!Array.isArray(rec.spouses)) {
    throw new Error(`unions[${index}].spouses: not an array`)
  }
  return {
    unionId: rec.unionId,
    marriageDate: rec.marriageDate === null ? null : assertStdDate(rec.marriageDate, `unions[${index}].marriageDate`),
    divorceDate: rec.divorceDate === null ? null : assertStdDate(rec.divorceDate, `unions[${index}].divorceDate`),
    spouses: rec.spouses.map((sp, si) => assertSpouse(sp, index, si)),
  }
}

/**
 * Strict parser for the union payload. THROWS an Error on a malformed shape
 * with the index and field name; WITHOUT a silent filter.
 */
export function parseFamilyUnions(raw: unknown): FamilyUnionInput[] {
  if (!Array.isArray(raw)) {
    throw new Error('unions: payload is not an array')
  }
  return raw.map((item, index) => assertUnion(item, index))
}

/**
 * Compute the divorce cohort rate per decade and the widowhood interval per
 * survivor sex from already validated unions. The full payload is returned
 * whatever the input content; an empty input yields empty decades and
 * survivors without throwing.
 */
export function computeDivorceWidowhood(unions: FamilyUnionInput[]): DivorceWidowhoodPayload {
  // Decade aggregation per key so input order does not change the result.
  const byDecade = new Map<number, { denominator: number; divorces: number }>()
  let exactMarriages = 0
  let divorces = 0

  for (const union of unions) {
    const marriage = exactYmd(union.marriageDate)
    const divorce = exactYmd(union.divorceDate)
    if (divorce !== null) divorces += 1
    if (marriage === null) continue
    exactMarriages += 1
    const decadeStart = Math.floor(marriage.y / 10) * 10
    const cell = byDecade.get(decadeStart) ?? { denominator: 0, divorces: 0 }
    cell.denominator += 1
    if (divorce !== null) cell.divorces += 1
    byDecade.set(decadeStart, cell)
  }

  const decades: DivorceDecadeRow[] = [...byDecade.entries()]
    .filter(([, cell]) => cell.denominator > 0)
    .sort((a, b) => a[0] - b[0])
    .map(([decadeStart, cell]) => ({
      decadeStart,
      label: `${decadeStart}s`,
      denominator: cell.denominator,
      divorces: cell.divorces,
      ratePct: Math.round((cell.divorces / cell.denominator) * 1000) / 10,
    }))

  // Widowhood: the interval belongs to the survivor's sex (the one who died first).
  const bySex = new Map<'M' | 'F', number[]>()
  let widowhoodPairs = 0

  for (const union of unions) {
    if (union.spouses.length !== 2) continue
    const [a, b] = union.spouses
    if (a.sex === b.sex) continue
    const deathA = exactYmd(a.deathDate)
    const deathB = exactYmd(b.deathDate)
    if (deathA === null || deathB === null) continue
    const cmp = compareYmd(deathA, deathB)
    if (cmp === 0) continue
    const earlier = cmp < 0 ? { spouse: a, death: deathA } : { spouse: b, death: deathB }
    const later = cmp < 0 ? deathB : deathA
    const interval = Math.abs(fullYears(earlier.death, later))
    const list = bySex.get(earlier.spouse.sex) ?? []
    list.push(interval)
    bySex.set(earlier.spouse.sex, list)
    widowhoodPairs += 1
  }

  const survivors: WidowhoodSurvivorRow[] = (['M', 'F'] as const)
    .filter((sex) => bySex.has(sex))
    .map((sex) => {
      const intervals = [...(bySex.get(sex) ?? [])].sort((x, y) => x - y)
      const n = intervals.length
      let median: number | null = null
      if (n > 0) {
        const mid = Math.floor(n / 2)
        const rawMedian = n % 2 === 1 ? intervals[mid] : (intervals[mid - 1] + intervals[mid]) / 2
        median = Math.round(rawMedian * 10) / 10
      }
      return { sex, count: n, medianYears: median, intervals }
    })

  return {
    decades,
    widowhood: { survivors },
    totalUnions: unions.length,
    exactMarriages,
    divorces,
    widowhoodPairs,
  }
}

/** Full pipeline: strict validation then compute. */
export function divorceWidowhoodFromRaw(raw: unknown): DivorceWidowhoodPayload {
  return computeDivorceWidowhood(parseFamilyUnions(raw))
}
