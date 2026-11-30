/**
 * Ancestor count distribution (v337 phase i): pure aggregate histogram module
 * for the number of known ancestors per individual.
 * Anchor: wt_statistic.php line 1067 getAncestorCountDistribution delegating
 * to kinshipRepository->ancestorCountDistribution, doc comment histogram of
 * known-ancestor counts per individual, 4-generation walk, 3-wide buckets.
 *
 * DEFINITION: input is an array of entries { personId: string, ancestors:
 * string[] }. ancestors is the list of known ancestor ids per individual, at
 * most 4 generations already filtered on the data side; the module does not
 * walk the graph and receives finished counts. Duplicate ids within one entry
 * are deduped with the children-per-family Set pattern. totalKnownAncestors =
 * unique union of ancestors across all entries.
 *
 * 3-wide buckets: 0-3, 4-7, 8-11, 12-15. Generation slots 1-4 hold 15
 * positions, so 15 falls into bucket 12-15; anything above 15 stays in the
 * same bucket (clamped to a 4-generation walk). buckets is ALWAYS 4 entries
 * in ascending order, counts may be 0.
 *
 * Strict parser: payload not an array, entry not an object, personId missing
 * or not a string, ancestors missing or not an array, or an ancestors element
 * that is not a string THROWS an indexed Error prefixed with
 * ancestor-count-distribution, never a silent filter.
 *
 * Purely deterministic: no I/O, no Date.now, no random, no em dash.
 */

/** One histogram row: bucket label plus the number of individuals. */
export interface AncestorCountBucket {
  label: string
  count: number
}

/** Full result of the ancestor count distribution. */
export interface AncestorCountDistributionResult {
  buckets: AncestorCountBucket[]
  totalPersons: number
  totalKnownAncestors: number
}

/** Bucket labels in ascending order, always 4 entries. */
const BUCKET_LABELS = ['0-3', '4-7', '8-11', '12-15'] as const

/**
 * Bucket index for one individual: 3-wide, a count above 15 still falls into
 * the last bucket (clamped to a 4-generation walk).
 */
function bucketIndex(knownCount: number): number {
  if (knownCount <= 3) return 0
  if (knownCount <= 7) return 1
  if (knownCount <= 11) return 2
  return 3
}

/**
 * Validate one indexed entry; a malformed shape THROWS. personId must be a
 * string, ancestors must be an array of strings.
 */
function assertEntry(
  raw: unknown,
  index: number,
): { personId: string, ancestors: string[] } {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error(`ancestor-count-distribution entry[${index}]: missing or not an object`)
  }
  const entry = raw as Record<string, unknown>
  if (typeof entry.personId !== 'string') {
    throw new Error(`ancestor-count-distribution entry[${index}].personId: missing or not a string`)
  }
  if (!Array.isArray(entry.ancestors)) {
    throw new Error(`ancestor-count-distribution entry[${index}].ancestors: missing or not an array`)
  }
  const ancestors = entry.ancestors.map((id, position) => {
    if (typeof id !== 'string') {
      throw new Error(`ancestor-count-distribution entry[${index}].ancestors[${position}]: missing or not a string`)
    }
    return id
  })
  return { personId: entry.personId, ancestors }
}

/**
 * Aggregate histogram of known ancestors per individual. Dedupe per entry
 * uses a Set, totalKnownAncestors is the unique union across entries.
 * Deterministic output, buckets always 4 entries in ascending order.
 */
export function computeAncestorCountDistribution(
  payload: unknown,
): AncestorCountDistributionResult {
  if (!Array.isArray(payload)) {
    throw new Error('ancestor-count-distribution: payload is not an array')
  }

  const bucketCounts = [0, 0, 0, 0]
  const allKnownAncestors = new Set<string>()

  for (let index = 0; index < payload.length; index += 1) {
    const entry = assertEntry(payload[index], index)
    const perEntry = new Set(entry.ancestors)
    for (const id of perEntry) allKnownAncestors.add(id)
    bucketCounts[bucketIndex(perEntry.size)] += 1
  }

  const buckets: AncestorCountBucket[] = BUCKET_LABELS.map((label, position) => ({
    label,
    count: bucketCounts[position],
  }))

  return {
    buckets,
    totalPersons: payload.length,
    totalKnownAncestors: allKnownAncestors.size,
  }
}
