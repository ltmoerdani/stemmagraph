/**
 * Test sibling age gap (v344 phase i): 21 cases per checklist
 * contract section 5, test style pattern v339/v343.
 */
import { describe, expect, it } from 'vitest'
import { computeSiblingAgeGap } from './sibling-age-gap'

const fam = (familyId: string, dates: string[]) => ({
  familyId,
  children: dates.map((birthDate, i) => ({ id: `${familyId}-c${i}`, birthDate })),
})

describe('computeSiblingAgeGap', () => {
  it('case 1: basic, one family with 3 children, consecutive gaps correct', () => {
    const r = computeSiblingAgeGap([fam('F1', ['1990-01-01', '1992-06-15', '1995-03-20'])])
    expect(r.gapsByYears).toEqual({ '2': 1, '3': 1 })
    expect(r.totalPairs).toBe(2)
    expect(r.familiesCounted).toBe(1)
    expect(r.maxGap).toBe(3)
  })

  it('case 2: gap 0 for twins in the same year enters key 0', () => {
    const r = computeSiblingAgeGap([fam('F1', ['1990-03-10', '1990-11-05'])])
    expect(r.gapsByYears).toEqual({ '0': 1 })
    expect(r.totalPairs).toBe(1)
    expect(r.maxGap).toBe(0)
  })

  it('case 3: multiple families accumulate across buckets', () => {
    const r = computeSiblingAgeGap([
      fam('F1', ['1990-01-01', '1991-01-01']),
      fam('F2', ['1980-05-05', '1980-05-06', '1983-05-05']),
    ])
    expect(r.gapsByYears).toEqual({ '0': 1, '1': 1, '3': 1 })
    expect(r.totalPairs).toBe(3)
    expect(r.familiesCounted).toBe(2)
    expect(r.maxGap).toBe(3)
  })

  it('case 4: a family with 1 child is skipped without error', () => {
    const r = computeSiblingAgeGap([fam('F1', ['1990-01-01'])])
    expect(r.gapsByYears).toEqual({})
    expect(r.totalPairs).toBe(0)
    expect(r.familiesCounted).toBe(0)
    expect(r.maxGap).toBeNull()
  })

  it('case 5: empty children skipped, empty result', () => {
    const r = computeSiblingAgeGap([fam('F1', [])])
    expect(r.gapsByYears).toEqual({})
    expect(r.totalPairs).toBe(0)
    expect(r.familiesCounted).toBe(0)
    expect(r.maxGap).toBeNull()
  })

  it('case 6: empty families input yields an empty result with maxGap null', () => {
    const r = computeSiblingAgeGap([])
    expect(r).toEqual({ gapsByYears: {}, totalPairs: 0, familiesCounted: 0, maxGap: null })
  })

  it('case 7: shuffled family input order yields an identical result', () => {
    const a = [fam('F1', ['1990-01-01', '1993-01-01']), fam('F2', ['1985-01-01', '1986-01-01'])]
    const b = [a[1], a[0]]
    expect(computeSiblingAgeGap(a)).toEqual(computeSiblingAgeGap(b))
  })

  it('case 8: shuffled child order inside a family is still sorted', () => {
    const urut = computeSiblingAgeGap([fam('F1', ['1990-01-01', '1992-01-01'])])
    const acak = computeSiblingAgeGap([fam('F1', ['1992-01-01', '1990-01-01'])])
    expect(acak).toEqual(urut)
    expect(acak.gapsByYears).toEqual({ '2': 1 })
  })

  it('case 9: a custom maxGapCap merges into the >=N key', () => {
    const r = computeSiblingAgeGap(
      [fam('F1', ['1990-01-01', '1995-01-01', '1998-01-01'])],
      { maxGapCap: 4 },
    )
    expect(r.gapsByYears).toEqual({ '>=4': 1, '3': 1 })
    expect(r.totalPairs).toBe(2)
    expect(r.maxGap).toBe(5)
  })

  it('case 10: the default maxGapCap 30 merges into >=30', () => {
    const r = computeSiblingAgeGap([fam('F1', ['1960-01-01', '1995-06-01'])])
    expect(r.gapsByYears).toEqual({ '>=30': 1 })
    expect(r.totalPairs).toBe(1)
    expect(r.maxGap).toBe(35)
  })

  it('case 11: a gap exactly on the cap still uses the numeric key', () => {
    const r = computeSiblingAgeGap([fam('F1', ['1960-01-01', '1990-01-01'])])
    expect(r.gapsByYears).toEqual({ '30': 1 })
  })

  it('case 12: invalid maxGapCap throws with the sibling-age-gap prefix', () => {
    expect(() => computeSiblingAgeGap([], { maxGapCap: 0 })).toThrow(/sibling-age-gap/)
    expect(() => computeSiblingAgeGap([], { maxGapCap: 1.5 })).toThrow(/sibling-age-gap/)
    expect(() => computeSiblingAgeGap([], { maxGapCap: -2 })).toThrow(/sibling-age-gap/)
  })

  it('case 13: duplicate families still counted, familiesCounted unique', () => {
    const f = fam('F1', ['1990-01-01', '1992-01-01'])
    const r = computeSiblingAgeGap([f, { ...f, children: [...f.children] }])
    expect(r.gapsByYears).toEqual({ '2': 2 })
    expect(r.totalPairs).toBe(2)
    expect(r.familiesCounted).toBe(1)
  })

  it('case 14: non-array input throws with index', () => {
    expect(() => computeSiblingAgeGap('bukan')).toThrow(/sibling-age-gap/)
    expect(() => computeSiblingAgeGap(null)).toThrow(/sibling-age-gap/)
  })

  it('case 15: non-object family entry throws with the family index', () => {
    expect(() => computeSiblingAgeGap([fam('F1', ['1990-01-01', '1991-01-01']), 42]))
      .toThrow(/family at index 1/)
    expect(() => computeSiblingAgeGap([null])).toThrow(/family at index 0/)
  })

  it('case 16: non-string familyId throws with index', () => {
    expect(() => computeSiblingAgeGap([{ familyId: 7, children: [] }]))
      .toThrow(/family at index 0 familyId/)
  })

  it('case 17: non-array children throws with index', () => {
    expect(() => computeSiblingAgeGap([{ familyId: 'F1', children: 'x' }]))
      .toThrow(/family at index 0 children/)
  })

  it('case 18: non-object child and non-string id throw with index', () => {
    expect(() => computeSiblingAgeGap([fam('F1', ['1990-01-01', '1991-01-01']), null]))
      .toThrow(/family at index 1/)
    expect(() =>
      computeSiblingAgeGap([
        { familyId: 'F1', children: [{ id: 1, birthDate: '1990-01-01' }, { id: 'b', birthDate: '1991-01-01' }] },
      ]),
    ).toThrow(/child at index 0 id/)
  })

  it('case 19: non-string birthDate and a wrong format throw with index', () => {
    expect(() =>
      computeSiblingAgeGap([{ familyId: 'F1', children: [{ id: 'a', birthDate: 19900101 }, { id: 'b', birthDate: '1991-01-01' }] }]),
    ).toThrow(/child at index 0 birthDate/)
    expect(() => computeSiblingAgeGap([fam('F1', ['1990/01/01', '1991-01-01'])]))
      .toThrow(/child at index 0 birthDate format/)
  })

  it('case 20: month 00 and 13 throw, 29 Feb valid in a leap year and rejected otherwise', () => {
    expect(() => computeSiblingAgeGap([fam('F1', ['1990-00-10', '1991-01-01'])])).toThrow(/month out of range/)
    expect(() => computeSiblingAgeGap([fam('F1', ['1990-13-10', '1991-01-01'])])).toThrow(/month out of range/)
    expect(() =>
      computeSiblingAgeGap([fam('F1', ['2000-02-29', '2001-01-01'])]),
    ).not.toThrow()
    expect(() => computeSiblingAgeGap([fam('F1', ['1900-02-29', '1901-01-01'])])).toThrow(/calendar/)
  })

  it('case 21: totalPairs and maxGap across a mix of caps and gap 0', () => {
    const r = computeSiblingAgeGap([
      fam('A', ['1980-01-01', '1980-12-31', '2015-01-01']),
      fam('B', ['1970-05-05', '1971-05-05']),
    ])
    expect(r.gapsByYears).toEqual({ '0': 1, '1': 1, '>=30': 1 })
    expect(r.totalPairs).toBe(3)
    expect(r.familiesCounted).toBe(2)
    expect(r.maxGap).toBe(35)
  })
})
