/**
 * v287 phase i: family size statistics, pure.
 *
 * FIRM PM Ardi contract 18 Oct 2026: abstract input { childIds: string[] }[]
 * without a DB, without prisma, without UI wiring. The number of children in
 * a family = the length of the childIds array (GEDCOM 7 term CHIL,
 * cardinality {0:M} repeating).
 *
 * Contract rules:
 * - A broken entry (childIds not an array) is skipped and counted in
 * excludedCount (pattern v283), not silently.
 * - null when families is empty or no entry is valid.
 * - average and median are rounded to 1 decimal (Math.round(x*10)/10, pattern
 * v267 v278). Standard median: an odd count takes the middle value, an even
 * count averages the two middle values.
 * - Buckets: zero = 0, oneToTwo = 1 to 2, threeToFour = 3 to 4, fivePlus >=
 * 5.
 * - Deterministic: input order does not change the aggregate result.
 */

/** Abstract family entry: only the list of child ids is used. */
export interface FamilySizeInput {
  childIds: string[]
}

/** Family size distribution per bucket. */
export interface FamilySizeDistribution {
  zero: number
  oneToTwo: number
  threeToFour: number
  fivePlus: number
}

/** Aggregate family size statistics result. */
export interface FamilySizeStats {
  average: number
  median: number
  max: number
  distribution: FamilySizeDistribution
  familyCount: number
  excludedCount: number
}

/** Round to 1 decimal, v267/v278 pattern. */
function round1(x: number): number {
  return Math.round(x * 10) / 10
}

/**
 * Compute family size statistics from the list of abstract families. Returns
 * null when families is empty or no entry is valid.
 */
export function computeFamilySizeStats(
  families: FamilySizeInput[],
): FamilySizeStats | null {
  if (!Array.isArray(families) || families.length === 0) return null

  const sizes: number[] = []
  let excludedCount = 0

  for (const family of families) {
    if (family === null || typeof family !== 'object' || !Array.isArray(family.childIds)) {
      excludedCount += 1
      continue
    }
    sizes.push(family.childIds.length)
  }

  if (sizes.length === 0) return null

  // Copy then sort: median and summation order become independent
  // of the input order (deterministic).
  const sorted = [...sizes].sort((a, b) => a - b)
  const familyCount = sorted.length
  const total = sorted.reduce((sum, n) => sum + n, 0)
  const average = round1(total / familyCount)

  const mid = Math.floor(familyCount / 2)
  const median =
    familyCount % 2 === 0
      ? round1((sorted[mid - 1] + sorted[mid]) / 2)
      : round1(sorted[mid])

  const distribution: FamilySizeDistribution = {
    zero: 0,
    oneToTwo: 0,
    threeToFour: 0,
    fivePlus: 0,
  }
  let max = 0
  for (const size of sorted) {
    if (size === 0) distribution.zero += 1
    else if (size <= 2) distribution.oneToTwo += 1
    else if (size <= 4) distribution.threeToFour += 1
    else distribution.fivePlus += 1
    if (size > max) max = size
  }

  return { average, median, max, distribution, familyCount, excludedCount }
}
