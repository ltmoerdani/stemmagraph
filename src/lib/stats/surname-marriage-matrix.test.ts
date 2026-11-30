import { describe, expect, it } from 'vitest'

import {
  computeSurnameMarriageMatrix,
  type SurnameMarriageMatrixResult,
  type SurnamePair,
} from './surname-marriage-matrix'

function pair(husbandSurname: string | null, wifeSurname: string | null): SurnamePair {
  return { husbandSurname, wifeSurname }
}

/**
 * `expect(result).not.toBeNull()` does not narrow the type in the eyes of TS,
 * so this helper enforces the same non-null invariant and at the same time
 * returns the already narrowed result for field access.
 */
function nonNull(result: SurnameMarriageMatrixResult | null): SurnameMarriageMatrixResult {
  expect(result).not.toBeNull()
  if (result === null) {
    throw new Error('computeSurnameMarriageMatrix returned null unexpectedly')
  }
  return result
}

describe('computeSurnameMarriageMatrix', () => {
  it('case 1: empty array returns null', () => {
    expect(computeSurnameMarriageMatrix([])).toBeNull()
  })

  it('case 2: one couple with different surnames, 2 nodes, 2x2 symmetric matrix with count 1', () => {
    const result = nonNull(computeSurnameMarriageMatrix([pair('Anshari', 'Bakri')]))
    expect(result).not.toBeNull()
    expect(result.nodes).toEqual(['Anshari', 'Bakri'])
    expect(result.matrix).toEqual([
      [0, 1],
      [1, 0],
    ])
    expect(result.totalPairs).toBe(1)
    expect(result.skippedMissing).toBe(0)
  })

  it('case 3: a couple with the same surname enters one node with a larger diagonal', () => {
    const result = nonNull(computeSurnameMarriageMatrix([
      pair('Anshari', 'Anshari'),
      pair('Anshari', 'Bakri'),
    ]))
    expect(result.nodes).toEqual(['Anshari', 'Bakri'])
    expect(result.matrix).toEqual([
      [1, 1],
      [1, 0],
    ])
    expect(result.totalPairs).toBe(2)
  })

  it('case 4: capitalisation variants Anshari vs anshari become one node, the first occurrence label wins', () => {
    const result = nonNull(computeSurnameMarriageMatrix([
      pair('Anshari', 'Bakri'),
      pair('anshari', 'Cakranegara'),
    ]))
    expect(result.nodes).toContain('Anshari')
    expect(result.nodes).not.toContain('anshari')
    expect(result.nodes).toHaveLength(3)
    const indexAnshari = result.nodes.indexOf('Anshari')
    expect(result.matrix[indexAnshari][indexAnshari]).toBe(0)
    expect(result.totalPairs).toBe(2)
  })

  it('case 5: whitespace on both sides trimmed before aggregation', () => {
    const result = nonNull(computeSurnameMarriageMatrix([
      pair('  Anshari  ', 'Bakri'),
      pair('Anshari', '   Bakri\t'),
    ]))
    expect(result.nodes).toEqual(['Anshari', 'Bakri'])
    expect(result.matrix).toEqual([
      [0, 2],
      [2, 0],
    ])
    expect(result.totalPairs).toBe(2)
    expect(result.skippedMissing).toBe(0)
  })

  it('case 6: null, empty, and whitespace-only go to skippedMissing', () => {
    const result = nonNull(computeSurnameMarriageMatrix([
      pair(null, 'Bakri'),
      pair('Anshari', ''),
      pair('   ', 'Cakranegara'),
      pair('Anshari', 'Bakri'),
    ]))
    expect(result.skippedMissing).toBe(3)
    expect(result.totalPairs).toBe(1)
    expect(result.nodes).toEqual(['Anshari', 'Bakri'])
  })

  it('case 7: topN truncates the weakest nodes out of the matrix', () => {
    const result = nonNull(computeSurnameMarriageMatrix(
      [
        pair('Aa', 'Bb'),
        pair('Bb', 'Cc'),
        pair('Cc', 'Dd'),
        pair('Dd', 'Ee'),
      ],
      { topN: 2 },
    ))
    expect(result.nodes).toHaveLength(2)
    // Bb, Cc, Dd each have 2 involvements; an alphabetical tie
    // lifts Bb and Cc, Aa and Ee (1 involvement) truncated
    expect(result.nodes).toEqual(['Bb', 'Cc'])
    expect(result.matrix).toEqual([
      [0, 1],
      [1, 0],
    ])
    // totalPairs still counts every valid pair even when nodes are truncated
    expect(result.totalPairs).toBe(4)
  })

  it('case 8: count ties sorted alphabetically by key ASC', () => {
    const result = nonNull(computeSurnameMarriageMatrix([
      pair('Zainal', 'Bakri'),
      pair('Anshari', 'Cakranegara'),
    ]))
    expect(result.nodes).toEqual(['Anshari', 'Bakri', 'Cakranegara', 'Zainal'])
  })

  it('case 9: symmetry [i][j] equals [j][i] on several cells', () => {
    const result = nonNull(computeSurnameMarriageMatrix([
      pair('Anshari', 'Bakri'),
      pair('Bakri', 'Cakranegara'),
      pair('Anshari', 'Cakranegara'),
      pair('Cakranegara', 'Anshari'),
    ]))
    const { matrix } = result
    expect(matrix).toHaveLength(3)
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 3; j += 1) {
        expect(matrix[i][j]).toBe(matrix[j][i])
      }
    }
    expect(matrix[0][1]).toBe(2)
    expect(matrix[0][2]).toBe(1)
    expect(matrix[1][2]).toBe(1)
  })

  it('case 10: pairs sorted by count DESC then key ASC', () => {
    const result = nonNull(computeSurnameMarriageMatrix([
      pair('Anshari', 'Bakri'),
      pair('Anshari', 'Bakri'),
      pair('Anshari', 'Bakri'),
      pair('Bakri', 'Cakranegara'),
      pair('Cakranegara', 'Anshari'),
      pair('Anshari', 'Anshari'),
    ]))
    expect(result.pairs).toEqual([
      { a: 'Anshari', b: 'Bakri', count: 3 },
      { a: 'Anshari', b: 'Anshari', count: 1 },
      { a: 'Anshari', b: 'Cakranegara', count: 1 },
      { a: 'Bakri', b: 'Cakranegara', count: 1 },
    ])
  })

  it('case 11: totalPairs and skippedMissing accurate on a mix', () => {
    const result = nonNull(computeSurnameMarriageMatrix([
      pair('Anshari', 'Bakri'),
      pair(null, null),
      pair('Anshari', 'Bakri'),
      pair('Dahlan', '   '),
      pair('Anshari', 'Anshari'),
    ]))
    expect(result.totalPairs).toBe(3)
    expect(result.skippedMissing).toBe(2)
  })

  it('case 12: determinism, shuffled input order yields identical output', () => {
    const base = [
      pair('Anshari', 'Bakri'),
      pair('Bakri', 'Cakranegara'),
      pair('Anshari', 'Anshari'),
      pair('Cakranegara', 'Bakri'),
      pair('Anshari', 'Cakranegara'),
    ]
    const shuffled = [
      pair('Cakranegara', 'Bakri'),
      pair('Anshari', 'Cakranegara'),
      pair('Anshari', 'Anshari'),
      pair('Anshari', 'Bakri'),
      pair('Bakri', 'Cakranegara'),
    ]
    const first = computeSurnameMarriageMatrix(base)
    const second = computeSurnameMarriageMatrix(shuffled)
    expect(first).toEqual(second)
  })

  it('extra case: the default topN 8 follows the anchor, the 9th node truncated', () => {
    const many: SurnamePair[] = [
      pair('Anshari', 'Bakri'),
      pair('Anshari', 'Cakranegara'),
      pair('Anshari', 'Dahlan'),
      pair('Anshari', 'Endang'),
      pair('Anshari', 'Fauzi'),
      pair('Anshari', 'Gani'),
      pair('Anshari', 'Hasan'),
      pair('Anshari', 'Iskandar'),
      pair('Anshari', 'Jamil'),
    ]
    const result = nonNull(computeSurnameMarriageMatrix(many))
    expect(result.nodes).toHaveLength(8)
    expect(result.nodes[0]).toBe('Anshari')
    expect(result.nodes).not.toContain('Jamil')
  })
})
