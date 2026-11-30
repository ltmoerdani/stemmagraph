/**
 * Test v343 phase i for the top-religions module per contract section 5:
 * basic aggregation, case-folded, count desc order, alphabetical ties,
 * default and custom limits, invalid limit, empty input, separate
 * unknown series, five indexed throw shapes, message prefix
 * via the regex /top-religions/, distinctCount, totalDated.
 */
import { describe, expect, it } from 'vitest'
import { computeTopReligions } from './top-religions'

function e(religion: string): { religion: string } {
  return { religion }
}

describe('computeTopReligions', () => {
  it('basic aggregation: frequency counted per normalised value', () => {
    const r = computeTopReligions([e('Islam'), e('Kristen'), e('Islam')])
    expect(r.items).toEqual([
      { label: 'islam', count: 2 },
      { label: 'kristen', count: 1 },
    ])
  })

  it('case-folded merge: spelling variants merge into one bucket', () => {
    const r = computeTopReligions([e('  Islam  '), e('ISLAM'), e('islam')])
    expect(r.items).toEqual([{ label: 'islam', count: 3 }])
  })

  it('count desc order: the largest bucket first', () => {
    const r = computeTopReligions([
      e('hindu'), e('islam'), e('islam'), e('islam'), e('hindu'),
    ])
    expect(r.items.map((i) => i.label)).toEqual(['islam', 'hindu'])
    expect(r.items.map((i) => i.count)).toEqual([3, 2])
  })

  it('alphabetical asc ties: equal counts sorted by ascending label', () => {
    const r = computeTopReligions([
      e('buddha'), e('kristen'), e('hindu'), e('islam'),
    ])
    expect(r.items.map((i) => i.label)).toEqual([
      'buddha', 'hindu', 'islam', 'kristen',
    ])
  })

  it('the default limit 8 truncates a ranking beyond 8 buckets', () => {
    const entries = 'abcdefghij'.split('').map((c) => e(c))
    const r = computeTopReligions(entries)
    expect(r.items).toHaveLength(8)
    expect(r.limit).toBe(8)
    expect(r.distinctCount).toBe(10)
  })

  it('custom limit: sliced to the given limit', () => {
    const entries = [e('a'), e('b'), e('c'), e('d')]
    const r = computeTopReligions(entries, { limit: 2 })
    expect(r.items).toEqual([
      { label: 'a', count: 1 },
      { label: 'b', count: 1 },
    ])
    expect(r.limit).toBe(2)
  })

  it('limit 1: only the top item', () => {
    const r = computeTopReligions([e('x'), e('x'), e('y')], { limit: 1 })
    expect(r.items).toEqual([{ label: 'x', count: 2 }])
  })

  it('invalid limit: 0 throws a top-religions prefixed message', () => {
    expect(() => computeTopReligions([e('islam')], { limit: 0 })).toThrow(
      /top-religions/,
    )
  })

  it('invalid limit: negative throws', () => {
    expect(() => computeTopReligions([e('islam')], { limit: -3 })).toThrow(
      'top-religions: limit must be an integer >= 1',
    )
  })

  it('invalid limit: fractional and NaN throw', () => {
    expect(() => computeTopReligions([], { limit: 1.5 })).toThrow(/top-religions/)
    expect(() => computeTopReligions([], { limit: Number.NaN })).toThrow(
      /top-religions/,
    )
  })

  it('empty input: all zeroed result, no throw', () => {
    const r = computeTopReligions([])
    expect(r).toEqual({ items: [], totalDated: 0, distinctCount: 0, limit: 8 })
  })

  it('empty string: separate unknown series, not in the ranking', () => {
    const r = computeTopReligions([e('islam'), e('   '), e('')])
    expect(r.items).toEqual([{ label: 'islam', count: 1 }])
    expect(r.totalDated).toBe(1)
    expect(r.distinctCount).toBe(1)
  })

  it('all empty strings: empty items, zeroed summary', () => {
    const r = computeTopReligions([e(''), e('  ')])
    expect(r.items).toEqual([])
    expect(r.totalDated).toBe(0)
    expect(r.distinctCount).toBe(0)
  })

  it('throw: non-array entries, the message names the prefix', () => {
    expect(() => computeTopReligions('islam')).toThrow(
      'top-religions: entries are not an array',
    )
    expect(() => computeTopReligions(null)).toThrow(/top-religions/)
  })

  it('throw: entry that is not an object, the message names the entry index', () => {
    const call = () => computeTopReligions([e('islam'), 'kristen'])
    expect(call).toThrow('top-religions: entries[1] is not an object')
    expect(call).toThrow(/top-religions/)
  })

  it('throw: null and numeric entries, the message names the entry index', () => {
    expect(() => computeTopReligions([null])).toThrow(
      'top-religions: entries[0] is not an object',
    )
    expect(() => computeTopReligions([e('a'), 42])).toThrow(/entries\[1\]/)
  })

  it('throw: religion that is not a string, the message names the entry index', () => {
    const bad = [{ religion: 7 }] as unknown[]
    expect(() => computeTopReligions(bad)).toThrow(
      'top-religions: entries[0].religion missing or not a string',
    )
    const missing = [{}] as unknown[]
    expect(() => computeTopReligions(missing)).toThrow(/entries\[0\]/)
  })

  it('message prefix: regex /top-religions/ on every throw shape', () => {
    const samples: Array<() => unknown> = [
      () => computeTopReligions('bukan array'),
      () => computeTopReligions([true]),
      () => computeTopReligions([{ religion: null }]),
      () => computeTopReligions([], { limit: 0 }),
    ]
    for (const call of samples) {
      expect(call).toThrow(/top-religions/)
    }
  })

  it('distinctCount exact: unique non-empty buckets', () => {
    const r = computeTopReligions([
      e('islam'), e('ISLAM'), e('kristen'), e(''), e('  '),
    ])
    expect(r.distinctCount).toBe(2)
  })

  it('totalDated exact: only non-empty string entries', () => {
    const r = computeTopReligions([
      e('islam'), e(' hindu '), e(''), e(' '), e('islam'),
    ])
    expect(r.totalDated).toBe(3)
    expect(r.distinctCount).toBe(2)
  })

  it('result shape: keys and the limit value present in the result', () => {
    const r = computeTopReligions([e('islam')], { limit: 3 })
    expect(Object.keys(r).sort()).toEqual([
      'distinctCount', 'items', 'limit', 'totalDated',
    ])
    expect(r.limit).toBe(3)
  })
})
