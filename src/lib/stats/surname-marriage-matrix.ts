/**
 * Surname marriage matrix (v313 phase i): pure module for the symmetric
 * surname x surname matrix from a marriage list, tree statistics pillar of
 * VISION-stemmagraph. Anchor: magicsunday/webtrees-statistics
 * getSurnameMarriageMatrix (line 156, default topN 8) with
 * MarriageMatrixRepository::surnameMarriageMatrix. Pattern reference, not a
 * code copy. No server/ imports, no prisma, no fetch: a pure transformation
 * of a surname pair array into numbers.
 *
 * Contract: computeSurnameMarriageMatrix(pairs, options) accepts a list of { husbandSurname,
 * wifeSurname } pairs typed string | null and produces:
 *   nodes: the topN surnames by total involvement (as husband or wife), count
 *   DESC, tie key ASC alphabetical;
 *   matrix: a symmetric n x n matrix, matrix[i][j] = number of pairs between
 *   node i and node j, the diagonal included (same surname);
 *   pairs: the list of aggregate pairs { a, b, count }, count DESC, tie key
 *   ASC;
 *   skippedMissing: pairs with a side that is null, empty, or whitespace
 *   only, they do not enter the matrix;
 *   totalPairs: all valid pairs (both sides filled).
 *   An empty input array returns null (pattern v267).
 *
 * Normalization: trim spaces on both sides. The dedup key is lowercase; the
 * node label uses the first occurrence form (spelling-variant folding,
 * pattern v311). A pair with the same surname (case-insensitive) counts in
 * the diagonal cell and the matrix stays symmetric ([i][j] equals [j][i]).
 * pairs only holds pairs between the topN selected nodes, parallel to the
 * matrix cells (chord diagram payload).
 *
 * Deterministic: no randomness, no system clock on the data path; aggregation
 * is summation so input order does not affect the output numbers.
 */

export interface SurnamePair {
  husbandSurname: string | null
  wifeSurname: string | null
}

export interface SurnameMarriagePair {
  a: string
  b: string
  count: number
}

export interface SurnameMarriageMatrixResult {
  nodes: string[]
  matrix: number[][]
  pairs: SurnameMarriagePair[]
  skippedMissing: number
  totalPairs: number
}

export interface SurnameMarriageMatrixOptions {
  /** Maximum number of nodes entering the matrix, default 8 (anchor). */
  topN?: number
}

/** Default topN follows the anchor getSurnameMarriageMatrix(int $topN = 8). */
const DEFAULT_TOP_N = 8

interface NodeAcc {
  key: string
  label: string
  involvement: number
}

interface PairAcc {
  keyA: string
  keyB: string
  count: number
}

function normalizeSurname(raw: string | null): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (trimmed.length === 0) return null
  return trimmed
}

function compareNodeDesc(a: NodeAcc, b: NodeAcc): number {
  if (a.involvement !== b.involvement) return b.involvement - a.involvement
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0
}

function comparePairDesc(a: PairAcc, b: PairAcc): number {
  if (a.count !== b.count) return b.count - a.count
  if (a.keyA !== b.keyA) return a.keyA < b.keyA ? -1 : 1
  if (a.keyB !== b.keyB) return a.keyB < b.keyB ? -1 : 1
  return 0
}

export function computeSurnameMarriageMatrix(
  pairs: readonly SurnamePair[],
  options: SurnameMarriageMatrixOptions = {},
): SurnameMarriageMatrixResult | null {
  if (pairs.length === 0) return null

  const topN = options.topN ?? DEFAULT_TOP_N

  const nodeByKey = new Map<string, NodeAcc>()
  const pairAccByKey = new Map<string, PairAcc>()
  let skippedMissing = 0
  let totalPairs = 0

  for (const pair of pairs) {
    const husband = normalizeSurname(pair.husbandSurname)
    const wife = normalizeSurname(pair.wifeSurname)
    if (husband === null || wife === null) {
      skippedMissing += 1
      continue
    }
    totalPairs += 1

    const husbandKey = husband.toLowerCase()
    const wifeKey = wife.toLowerCase()

    let husbandNode = nodeByKey.get(husbandKey)
    if (husbandNode === undefined) {
      husbandNode = { key: husbandKey, label: husband, involvement: 0 }
      nodeByKey.set(husbandKey, husbandNode)
    }
    husbandNode.involvement += 1

    let wifeNode = nodeByKey.get(wifeKey)
    if (wifeNode === undefined) {
      wifeNode = { key: wifeKey, label: wife, involvement: 0 }
      nodeByKey.set(wifeKey, wifeNode)
    }
    wifeNode.involvement += 1

    const keyA = husbandKey <= wifeKey ? husbandKey : wifeKey
    const keyB = husbandKey <= wifeKey ? wifeKey : husbandKey
    const pairKey = `${keyA}\u0000${keyB}`
    let acc = pairAccByKey.get(pairKey)
    if (acc === undefined) {
      acc = { keyA, keyB, count: 0 }
      pairAccByKey.set(pairKey, acc)
    }
    acc.count += 1
  }

  const rankedNodes = Array.from(nodeByKey.values()).sort(compareNodeDesc)
  const selectedNodes = rankedNodes.slice(0, Math.max(topN, 0))
  const indexByKey = new Map<string, number>()
  selectedNodes.forEach((node, index) => indexByKey.set(node.key, index))

  const size = selectedNodes.length
  const matrix: number[][] = Array.from({ length: size }, () =>
    new Array<number>(size).fill(0),
  )

  const sortedPairs = Array.from(pairAccByKey.values()).sort(comparePairDesc)
  const outputPairs: SurnameMarriagePair[] = []

  for (const acc of sortedPairs) {
    const indexA = indexByKey.get(acc.keyA)
    const indexB = indexByKey.get(acc.keyB)
    if (indexA === undefined || indexB === undefined) continue
    matrix[indexA][indexB] += acc.count
    if (indexA !== indexB) matrix[indexB][indexA] += acc.count
    const labelA = nodeByKey.get(acc.keyA)?.label ?? acc.keyA
    const labelB = nodeByKey.get(acc.keyB)?.label ?? acc.keyB
    outputPairs.push({ a: labelA, b: labelB, count: acc.count })
  }

  return {
    nodes: selectedNodes.map((node) => node.label),
    matrix,
    pairs: outputPairs,
    skippedMissing,
    totalPairs,
  }
}
