/**
 * Remarriage interval (v327 phase i): pure module for family demographic
 * statistics, pillar 2 of VISION-stemmagraph. Research anchor:
 * wt_statistic.php line 869 getRemarriageIntervalDistribution (month bands
 * from less than 6 to 60+). Sibling of divorce-widowhood.ts (v325) and
 * consanguinity.ts (v326).
 *
 * METRIC: the full months between the death of a spouse (DEAT of the spouse
 * in u1) and the survivor's next marriage (MARR of u2). Different from the
 * v325 widowhood interval, which measures death to death.
 *
 * DEFINITION (contract drafts/kontrak-stg-v327-remarriage-interval):
 * - Chain per person: the unions where the person is a spouse, EXACT MARR
 * only, sorted by MARR calendar tuple (tie: input order).
 * - The interval between two consecutive unions u1 then u2 on the same chain,
 * survivor = person. Requirement: the other spouse in u1 has an EXACT DEAT.
 * - Full months, tuple-based: (y2-y1)*12 + (m2-m1), minus 1 when d2 < d1
 * (anniversary not yet reached), minimum 0.
 * - MARR of u2 equal to or earlier than the DEAT of the u1 spouse: counted in
 * anomalies, does not enter a band, the chain continues.
 * - Bands: '<6', '6-11', '12-23', '24-35', '36-47', '48-59', '60+'.
 * - personsWithChains = unique persons with at least one valid interval or
 * anomaly.
 * - Deterministic: aggregation per band key and a Set of persons, a random
 * input order yields an identical result. An empty input is valid and does
 * NOT throw.
 */

/** Structured date in the style of the PartialDate column (the relevant subset). */
export interface StdDate {
  /** "EXACT" for a definite date; any other kind is equivalent to null in the count. */
  dateKind: string
  yearStart: number | null
  monthStart: number | null
  dayStart: number | null
}

export interface RemarriageSpouseInput {
  id: string
  sex: 'M' | 'F'
  deathDate: StdDate | null
}

export interface RemarriageUnionInput {
  unionId: string
  marriageDate: StdDate | null
  spouses: RemarriageSpouseInput[]
}

export interface RemarriageBandRow {
  /** Label band kontrak: '<6', '6-11', '12-23', '24-35', '36-47', '48-59', '60+'. */
  band: string
  count: number
}

export interface RemarriageIntervalPayload {
  /** 7 bands in contract order, always complete. */
  bands: RemarriageBandRow[]
  /** Number of valid intervals that entered a band. */
  survivorsTotal: number
  /** MARR of u2 equal to or earlier than the DEAT of the u1 spouse. */
  anomalies: number
  /** Unique persons with at least one valid interval or anomaly. */
  personsWithChains: number
}

interface Ymd {
  y: number
  m: number
  d: number
}

/** EXACT date with complete calendar components; otherwise null. */
function exactYmd(date: StdDate | null): Ymd | null {
  if (date === null) return null
  if (date.dateKind !== 'EXACT') return null
  const { yearStart, monthStart, dayStart } = date
  if (yearStart === null || monthStart === null || dayStart === null) return null
  return { y: yearStart, m: monthStart, d: dayStart }
}

/** Calendar tuple comparison: -1 a earlier, 1 a later, 0 equal. */
function compareYmd(a: Ymd, b: Ymd): number {
  if (a.y !== b.y) return a.y < b.y ? -1 : 1
  if (a.m !== b.m) return a.m < b.m ? -1 : 1
  if (a.d !== b.d) return a.d < b.d ? -1 : 1
  return 0
}

/**
 * Full months from -> to: (y2-y1)*12 + (m2-m1), minus 1 when the to day is
 * smaller than the from day (anniversary not yet reached), minimum 0.
 */
function fullMonths(from: Ymd, to: Ymd): number {
  let months = (to.y - from.y) * 12 + (to.m - from.m)
  if (to.d < from.d) months -= 1
  if (months < 0) months = 0
  return months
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
function assertSpouse(raw: unknown, ui: number, si: number): RemarriageSpouseInput {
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
function assertUnion(raw: unknown, index: number): RemarriageUnionInput {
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
    spouses: rec.spouses.map((sp, si) => assertSpouse(sp, index, si)),
  }
}

/**
 * Strict parser for the union payload. THROWS an Error on a malformed shape
 * with the index and field name; WITHOUT a silent filter.
 */
export function parseRemarriageUnions(raw: unknown): RemarriageUnionInput[] {
  if (!Array.isArray(raw)) {
    throw new Error('unions: payload is not an array')
  }
  return raw.map((item, index) => assertUnion(item, index))
}

const BAND_LABELS = ['<6', '6-11', '12-23', '24-35', '36-47', '48-59', '60+'] as const

function bandOf(months: number): string {
  if (months < 6) return '<6'
  if (months < 12) return '6-11'
  if (months < 24) return '12-23'
  if (months < 36) return '24-35'
  if (months < 48) return '36-47'
  if (months < 60) return '48-59'
  return '60+'
}

/**
 * Compute the remarriage interval band distribution from validated unions.
 * The full payload is returned whatever the input content; an empty input
 * yields bands with 7 zero entries without throwing.
 */
export function computeRemarriageIntervals(unions: RemarriageUnionInput[]): RemarriageIntervalPayload {
  const bands: RemarriageBandRow[] = BAND_LABELS.map((band) => ({ band, count: 0 }))
  const bandIndex = new Map<string, number>(BAND_LABELS.map((b, i) => [b, i]))
  let survivorsTotal = 0
  let anomalies = 0
  const chainedPersons = new Set<string>()

  // Collect the per-person chains: unions with an EXACT MARR that contain the person.
  // Structure: personId -> array {union, marr, otherSpouses, inputIndex}.
  interface ChainEntry {
    union: RemarriageUnionInput
    marr: Ymd
    index: number
  }
  const chains = new Map<string, ChainEntry[]>()

  unions.forEach((union, index) => {
    const marr = exactYmd(union.marriageDate)
    if (marr === null) return
    union.spouses.forEach((spouse) => {
      const list = chains.get(spouse.id) ?? []
      list.push({ union, marr, index })
      chains.set(spouse.id, list)
    })
  })

  // Sort each chain: MARR tuple ascending, tie input order.
  for (const list of chains.values()) {
    list.sort((a, b) => {
      const c = compareYmd(a.marr, b.marr)
      if (c !== 0) return c
      return a.index - b.index
    })
  }

  // Walk consecutive union pairs per person.
  for (const [personId, list] of chains) {
    for (let i = 0; i + 1 < list.length; i += 1) {
      const u1 = list[i]
      const u2 = list[i + 1]
      const other = u1.union.spouses.find((sp) => sp.id !== personId)
      if (other === undefined) continue
      const deat = exactYmd(other.deathDate)
      if (deat === null) continue
      const months = fullMonths(deat, u2.marr)
      // MARR of u2 equal to or earlier than the DEAT: anomaly, the chain continues.
      if (compareYmd(u2.marr, deat) <= 0) {
        anomalies += 1
        chainedPersons.add(personId)
        continue
      }
      const band = bandOf(months)
      bands[bandIndex.get(band) as number].count += 1
      survivorsTotal += 1
      chainedPersons.add(personId)
    }
  }

  return {
    bands,
    survivorsTotal,
    anomalies,
    personsWithChains: chainedPersons.size,
  }
}
