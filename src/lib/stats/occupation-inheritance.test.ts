import { describe, expect, it } from 'vitest'
import {
  computeOccupationInheritance,
  type OccupationInheritanceRecord,
} from './occupation-inheritance'

function rec(
  childId: string,
  childProfession: string | null,
  fatherProfession: string | null,
  motherProfession: string | null,
): OccupationInheritanceRecord {
  return { childId, childProfession, fatherProfession, motherProfession }
}

describe('computeOccupationInheritance', () => {
  it('basic father and mother flow with a multi-child aggregate', () => {
    const result = computeOccupationInheritance([
      rec('C1', 'farmer', 'blacksmith', null),
      rec('C2', 'farmer', 'blacksmith', null),
      rec('C3', 'smith', 'blacksmith', 'weaver'),
    ])
    expect(result.flows).toEqual([
      { from: 'blacksmith', to: 'farmer', count: 2 },
      { from: 'blacksmith', to: 'smith', count: 1 },
      { from: 'weaver', to: 'smith', count: 1 },
    ])
    expect(result.totalFlows).toBe(4)
    expect(result.childrenWithFlow).toBe(3)
    expect(result.childrenExcluded).toBe(0)
  })

  it('one child whose parents both have a profession yields two flows', () => {
    const result = computeOccupationInheritance([
      rec('C1', 'cook', 'smith', 'weaver'),
    ])
    expect(result.flows).toEqual([
      { from: 'smith', to: 'cook', count: 1 },
      { from: 'weaver', to: 'cook', count: 1 },
    ])
    expect(result.totalFlows).toBe(2)
    expect(result.childrenWithFlow).toBe(1)
    expect(result.childrenExcluded).toBe(0)
  })

  it('father only and mother only each yield one flow', () => {
    const result = computeOccupationInheritance([
      rec('C1', 'farmer', 'smith', null),
      rec('C2', 'baker', null, 'weaver'),
      rec('C3', 'cook', 'smith', 'weaver'),
    ])
    expect(result.flows).toEqual([
      { from: 'smith', to: 'cook', count: 1 },
      { from: 'smith', to: 'farmer', count: 1 },
      { from: 'weaver', to: 'baker', count: 1 },
      { from: 'weaver', to: 'cook', count: 1 },
    ])
    expect(result.totalFlows).toBe(4)
    expect(result.childrenWithFlow).toBe(3)
    expect(result.childrenExcluded).toBe(0)
  })

  it('shuffled input order yields identical output', () => {
    const base = [
      rec('C1', 'farmer', 'blacksmith', null),
      rec('C2', 'smith', 'blacksmith', 'weaver'),
      rec('C3', 'baker', null, 'weaver'),
      rec('C4', 'cook', 'smith', 'weaver'),
    ]
    const shuffled = [
      rec('C3', 'baker', null, 'weaver'),
      rec('C4', 'cook', 'smith', 'weaver'),
      rec('C1', 'farmer', 'blacksmith', null),
      rec('C2', 'smith', 'blacksmith', 'weaver'),
    ]
    expect(computeOccupationInheritance(shuffled)).toEqual(
      computeOccupationInheritance(base),
    )
  })

  it('sort count DESC then tie from ASC then to ASC', () => {
    const result = computeOccupationInheritance([
      rec('C1', 'zeta', 'alpha', null),
      rec('C2', 'beta', 'alpha', null),
      rec('C3', 'delta', 'chi', null),
      rec('C4', 'gamma', 'chi', null),
    ])
    expect(result.flows).toEqual([
      { from: 'alpha', to: 'beta', count: 1 },
      { from: 'alpha', to: 'zeta', count: 1 },
      { from: 'chi', to: 'delta', count: 1 },
      { from: 'chi', to: 'gamma', count: 1 },
    ])
    expect(result.totalFlows).toBe(4)
  })

  it('a child without a valid profession is dropped', () => {
    const result = computeOccupationInheritance([
      rec('C1', null, 'farmer', null),
      rec('C2', '', 'farmer', null),
      rec('C3', '   ', 'farmer', null),
    ])
    expect(result.flows).toEqual([])
    expect(result.totalFlows).toBe(0)
    expect(result.childrenWithFlow).toBe(0)
    expect(result.childrenExcluded).toBe(3)
  })

  it('a child with a profession but no parent with one is dropped', () => {
    const result = computeOccupationInheritance([
      rec('C1', 'farmer', null, null),
      rec('C2', 'baker', '', '   '),
    ])
    expect(result.flows).toEqual([])
    expect(result.totalFlows).toBe(0)
    expect(result.childrenWithFlow).toBe(0)
    expect(result.childrenExcluded).toBe(2)
  })

  it('parent profession null, empty, or whitespace is invalid, valid ones still counted', () => {
    const result = computeOccupationInheritance([
      rec('C1', 'farmer', null, ''),
      rec('C2', 'baker', '   ', null),
      rec('C3', 'cook', ' tailor ', null),
    ])
    expect(result.flows).toEqual([{ from: 'tailor', to: 'cook', count: 1 }])
    expect(result.totalFlows).toBe(1)
    expect(result.childrenWithFlow).toBe(1)
    expect(result.childrenExcluded).toBe(2)
  })

  it('whitespace collapse and case-fold normalisation aggregates one flow', () => {
    const result = computeOccupationInheritance([
      rec('C1', '  Farmer ', 'BLACKSMITH', null),
      rec('C2', 'FARMER', 'blacksmith  ', 'weaver'),
      rec('C3', 'farmer', null, '  WEA\tVER '),
    ])
    expect(result.flows).toEqual([
      { from: 'blacksmith', to: 'farmer', count: 2 },
      { from: 'wea ver', to: 'farmer', count: 1 },
      { from: 'weaver', to: 'farmer', count: 1 },
    ])
    expect(result.totalFlows).toBe(4)
    expect(result.childrenWithFlow).toBe(3)
    expect(result.childrenExcluded).toBe(0)
  })

  it('like-to-like farmer to farmer stays valid', () => {
    const result = computeOccupationInheritance([
      rec('C1', 'farmer', 'Farmer', null),
      rec('C2', 'FARMER', ' farmer ', 'farmer'),
    ])
    expect(result.flows).toEqual([
      { from: 'farmer', to: 'farmer', count: 3 },
    ])
    expect(result.totalFlows).toBe(3)
    expect(result.childrenWithFlow).toBe(2)
    expect(result.childrenExcluded).toBe(0)
  })

  it('empty input yields a fully zeroed output', () => {
    const result = computeOccupationInheritance([])
    expect(result).toEqual({
      flows: [],
      totalFlows: 0,
      childrenWithFlow: 0,
      childrenExcluded: 0,
    })
  })

  it('throws when records is not an array', () => {
    expect(() => computeOccupationInheritance('bukan array')).toThrowError(
      /^occupation-inheritance: input records must be an array$/,
    )
  })

  it('non-object entry throws with index', () => {
    const payload = [rec('C1', 'farmer', null, null), 42]
    expect(() => computeOccupationInheritance(payload)).toThrowError(
      /^occupation-inheritance: entry at index 1 is not an object$/,
    )
  })

  it('throws on a non-string childId with index', () => {
    const payload = [
      rec('C1', 'farmer', null, null),
      { childId: 42, childProfession: 'farmer', fatherProfession: null, motherProfession: null },
    ]
    expect(() => computeOccupationInheritance(payload)).toThrowError(
      /^occupation-inheritance: entry at index 1 childId must be a string$/,
    )
  })

  it('empty childId string throws with index', () => {
    const payload = [rec('', 'farmer', null, null)]
    expect(() => computeOccupationInheritance(payload)).toThrowError(
      /^occupation-inheritance: entry at index 0 childId must not be an empty string$/,
    )
  })

  it('throws on wrong-typed childProfession with the index', () => {
    const payload = [
      { childId: 'C1', childProfession: 42, fatherProfession: null, motherProfession: null },
    ]
    expect(() => computeOccupationInheritance(payload)).toThrowError(
      /^occupation-inheritance: entry at index 0 childProfession must be a string or null$/,
    )
  })

  it('throws on wrong-typed fatherProfession with the index', () => {
    const payload = [
      { childId: 'C1', childProfession: 'farmer', fatherProfession: true, motherProfession: null },
    ]
    expect(() => computeOccupationInheritance(payload)).toThrowError(
      /^occupation-inheritance: entry at index 0 fatherProfession must be a string or null$/,
    )
  })

  it('throws on wrong-typed motherProfession with the index', () => {
    const payload = [
      { childId: 'C1', childProfession: 'farmer', fatherProfession: null, motherProfession: 7 },
    ]
    expect(() => computeOccupationInheritance(payload)).toThrowError(
      /^occupation-inheritance: entry at index 0 motherProfession must be a string or null$/,
    )
  })

  it('duplicate childId counted twice', () => {
    const result = computeOccupationInheritance([
      rec('C1', 'farmer', 'smith', null),
      rec('C1', 'baker', 'weaver', null),
    ])
    expect(result.flows).toEqual([
      { from: 'smith', to: 'farmer', count: 1 },
      { from: 'weaver', to: 'baker', count: 1 },
    ])
    expect(result.totalFlows).toBe(2)
    expect(result.childrenWithFlow).toBe(2)
    expect(result.childrenExcluded).toBe(0)
  })
})
