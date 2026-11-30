/**
 * Multiple birth rate per century (v324 phase i): pure module for multiple
 * birth statistics, pillar 2 of VISION-stemmagraph. Anchor: wt_statistic.php
 * getMultipleBirthRateByCentury line 1009, one series per multiplicity
 * (twins/triplets/quadruplets/quintuplets+), a per-century share over dated
 * births, detecting siblings in one FAM with BIRT dates within <= 1 day.
 *
 * DEFINITION: two births in one family count as a multiple birth when both
 * dates are complete (non-null year+month+day) AND the absolute day
 * difference is <= 1 day. The day difference is computed via Date.UTC with no
 * timezone so crossing midnight (31 Dec to 1 Jan) stays valid.
 *
 * Groups use transitive connectivity within one family: A-B twins and B-C
 * twins make A-B-C one triplet group. A group's century is taken from the
 * OLDEST member (earliest date), deterministic and independent of input
 * order; the century label is "<start>-<start+99>".
 *
 * A partial date (a null component) is a VALID input and counted as undated:
 * it does not join twin detection and does not affect the century.
 *
 * Strict parser (pattern v308-v323): parseFamilyBirthGroups THROWS an Error
 * with the field name and index on a malformed payload, silent filtering is
 * FORBIDDEN.
 *
 * Deterministic: no system clock, no randomness, aggregation per key so input
 * array order does not change the output.
 */

export interface FamilyBirth {
  birthYear: number | null
  birthMonth: number | null
  birthDay: number | null
}

export interface FamilyBirthGroup {
  familyId: string
  births: FamilyBirth[]
}

export interface MultipleBirthRateCentury {
  start: number
  label: string
}

export interface MultipleBirthRateCell {
  centuryStart: number
  sharePct: number
  count: number
}

export interface MultipleBirthRateSeriesEntry {
  multiplicity: number
  cells: MultipleBirthRateCell[]
}

export interface MultipleBirthRatePayload {
  centuries: MultipleBirthRateCentury[]
  series: MultipleBirthRateSeriesEntry[]
  totalBirths: number
  datedBirths: number
  multipleBirths: number
}

/** Complete date => number of proleptic Gregorian days via Date.UTC. */
function exactUtcDays(birth: FamilyBirth): number | null {
  const { birthYear, birthMonth, birthDay } = birth
  if (birthYear === null || birthMonth === null || birthDay === null) return null
  return Date.UTC(birthYear, birthMonth - 1, birthDay) / 86_400_000
}

function isDated(birth: FamilyBirth): boolean {
  return birth.birthYear !== null && birth.birthMonth !== null && birth.birthDay !== null
}

function centuryStartFor(year: number): number {
  return Math.floor(year / 100) * 100
}

function centuryLabel(start: number): string {
  return `${start}-${start + 99}`
}

/**
 * Group birth indices within one family via union-find: a pair is adjacent
 * when both are dated and the absolute day difference is <= 1. Returns the
 * list of groups holding indices, only size >= 2.
 */
function groupMultipleBirths(births: FamilyBirth[]): number[][] {
  const n = births.length
  const parent = new Int32Array(n)
  for (let i = 0; i < n; i += 1) parent[i] = i

  function find(x: number): number {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]]
      x = parent[x]
    }
    return x
  }

  function union(a: number, b: number): void {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) parent[rb] = ra
  }

  const days = births.map(exactUtcDays)
  for (let i = 0; i < n; i += 1) {
    // Copy to a local: indexed access is not narrowed by element checks.
    const daysI = days[i]
    if (daysI === null) continue
    for (let j = i + 1; j < n; j += 1) {
      const daysJ = days[j]
      if (daysJ === null) continue
      if (Math.abs(daysI - daysJ) <= 1) union(i, j)
    }
  }

  const byRoot = new Map<number, number[]>()
  for (let i = 0; i < n; i += 1) {
    const root = find(i)
    const bucket = byRoot.get(root)
    if (bucket === undefined) byRoot.set(root, [i])
    else bucket.push(i)
  }
  return [...byRoot.values()].filter((group) => group.length >= 2)
}

/**
 * Compute the multiple birth rate per century. An empty input or no groups
 * still returns the full payload without throwing.
 */
export function computeMultipleBirthRate(
  groups: FamilyBirthGroup[],
): MultipleBirthRatePayload {
  let totalBirths = 0
  let datedBirths = 0
  let multipleBirths = 0

  const datedPerCentury = new Map<number, number>()
  const groupCountPerCentury = new Map<number, Map<number, number>>()

  for (const group of groups) {
    for (const birth of group.births) {
      totalBirths += 1
      if (!isDated(birth)) continue
      datedBirths += 1
      // isDated narrows the object content, not the birthYear variable read
      // again here; copy to a local so its type is number.
      const birthYear = birth.birthYear
      if (birthYear === null) continue
      const centuryStart = centuryStartFor(birthYear)
      datedPerCentury.set(centuryStart, (datedPerCentury.get(centuryStart) ?? 0) + 1)
    }

    const dayByIndex = new Map<number, number>()
    group.births.forEach((birth, index) => {
      const days = exactUtcDays(birth)
      if (days !== null) dayByIndex.set(index, days)
    })

    for (const memberIndexes of groupMultipleBirths(group.births)) {
      // Every group member is necessarily dated (the union only merges
      // births with a complete date).
      let earliestDays = Number.POSITIVE_INFINITY
      for (const index of memberIndexes) {
        const days = dayByIndex.get(index) as number
        if (days < earliestDays) earliestDays = days
      }
      // The group century comes from the FIRST born member (earliest date);
      // deterministic, independent of input order.
      const firstBorn = memberIndexes.find(
        (index) => dayByIndex.get(index) === earliestDays,
      ) as number
      const centuryStart = centuryStartFor(group.births[firstBorn].birthYear as number)
      // Counting is based on BIRTHs (not deliveries) so sharePct matches the
      // "share of dated births" anchor and multipleBirths = the sum of all
      // counts in the series.
      const multiplicity = memberIndexes.length
      multipleBirths += multiplicity
      let perCentury = groupCountPerCentury.get(multiplicity)
      if (perCentury === undefined) {
        perCentury = new Map<number, number>()
        groupCountPerCentury.set(multiplicity, perCentury)
      }
      perCentury.set(centuryStart, (perCentury.get(centuryStart) ?? 0) + multiplicity)
    }
  }

  const centuryStarts = [...datedPerCentury.keys()].sort((a, b) => a - b)
  const centuries = centuryStarts.map((start) => ({
    start,
    label: centuryLabel(start),
  }))

  const multiplicities = [...groupCountPerCentury.keys()].sort((a, b) => a - b)
  const series = multiplicities.map((multiplicity) => {
    const perCentury = groupCountPerCentury.get(multiplicity) as Map<number, number>
    const cells = [...perCentury.entries()]
      .filter(([, count]) => count > 0)
      .sort((a, b) => a[0] - b[0])
      .map(([centuryStart, count]) => {
        const base = datedPerCentury.get(centuryStart) ?? 0
        const sharePct = base === 0 ? 0 : Math.round((count / base) * 1000) / 10
        return { centuryStart, sharePct, count }
      })
    return { multiplicity, cells }
  })

  return { centuries, series, totalBirths, datedBirths, multipleBirths }
}

/** Validate one birth; throw an Error with the family and birth index. */
function assertBirth(raw: unknown, familyIndex: number, birthIndex: number): FamilyBirth {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error(
      `multiple birth rate family[${familyIndex}].births[${birthIndex}]: not an object`,
    )
  }
  const record = raw as Record<string, unknown>
  for (const field of ['birthYear', 'birthMonth', 'birthDay'] as const) {
    const value = record[field]
    if (typeof value !== 'number' && value !== null) {
      throw new Error(
        `multiple birth rate family[${familyIndex}].births[${birthIndex}].${field}: must be a number or null`,
      )
    }
  }
  return {
    birthYear: record.birthYear as number | null,
    birthMonth: record.birthMonth as number | null,
    birthDay: record.birthDay as number | null,
  }
}

/** Validate one family; throw an Error with the index and field name. */
function assertFamilyBirthGroup(raw: unknown, index: number): FamilyBirthGroup {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error(`multiple birth rate family[${index}]: not an object`)
  }
  const record = raw as Record<string, unknown>
  if (typeof record.familyId !== 'string') {
    throw new Error(`multiple birth rate family[${index}].familyId: missing or not a string`)
  }
  if (!Array.isArray(record.births)) {
    throw new Error(`multiple birth rate family[${index}].births: not an array`)
  }
  return {
    familyId: record.familyId,
    births: record.births.map((birth, birthIndex) =>
      assertBirth(birth, index, birthIndex),
    ),
  }
}

/**
 * Strict parser for the multiple birth rate payload. Payload not an array,
 * element not an object, familyId not a string, births not an array, or a
 * date field that is not number/null => THROWS an Error.
 */
export function parseFamilyBirthGroups(payload: unknown): FamilyBirthGroup[] {
  if (!Array.isArray(payload)) {
    throw new Error('multiple birth rate payload: not an array')
  }
  return payload.map((group, index) => assertFamilyBirthGroup(group, index))
}
