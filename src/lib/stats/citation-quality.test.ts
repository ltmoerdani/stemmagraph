import { describe, expect, it } from 'vitest'
import { computeCitationQuality } from './citation-quality'

describe('computeCitationQuality', () => {
  it('case 1: empty input yields null, empty and filled are distinguished', () => {
    expect(computeCitationQuality([])).toBeNull()
  })

  it('case 2: enum distribution 0-3 correct', () => {
    const r = computeCitationQuality([
      { sourcePointer: '@S1@', quay: '3' },
      { sourcePointer: '@S1@', quay: '1' },
      { sourcePointer: '@S2@', quay: '3' },
      { sourcePointer: '@S2@', quay: '2' },
      { sourcePointer: '@S3@', quay: '0' },
    ])
    expect(r).not.toBeNull()
    expect(r!.total).toBe(5)
    expect(r!.quayValues).toEqual([
      { value: '0', count: 1 },
      { value: '1', count: 1 },
      { value: '2', count: 1 },
      { value: '3', count: 2 },
    ])
    expect(r!.missingQuay).toBe(0)
    expect(r!.invalidQuay).toEqual([])
  })

  it('case 3: undefined quay goes to missingQuay, not quayValues', () => {
    const r = computeCitationQuality([
      { sourcePointer: '@S1@' },
      { sourcePointer: '@S2@', quay: '2' },
      { sourcePointer: '@S3@' },
    ])
    expect(r!.missingQuay).toBe(2)
    expect(r!.quayValues).toEqual([{ value: '2', count: 1 }])
  })

  it('case 4: quay 0 goes to quayValues NOT missing, empty and 0 distinguished', () => {
    const r = computeCitationQuality([
      { sourcePointer: '@S1@', quay: '0' },
      { sourcePointer: '@S2@' },
    ])
    expect(r!.quayValues).toEqual([{ value: '0', count: 1 }])
    expect(r!.missingQuay).toBe(1)
  })

  it('case 5: non-standard quay kept verbatim, no trim, no case folding', () => {
    const r = computeCitationQuality([
      { sourcePointer: '@S1@', quay: '5' },
      { sourcePointer: '@S1@', quay: 'primary' },
      { sourcePointer: '@S2@', quay: ' ' },
    ])
    expect(r!.invalidQuay).toEqual([
      { value: ' ', count: 1 },
      { value: '5', count: 1 },
      { value: 'primary', count: 1 },
    ])
    expect(r!.quayValues).toEqual([])
  })

  it('case 6: empty quay string goes to invalidQuay without throw', () => {
    const r = computeCitationQuality([{ sourcePointer: '@S1@', quay: '' }])
    expect(r!.invalidQuay).toEqual([{ value: '', count: 1 }])
  })

  it('case 7: invalidQuay distinct plus repeated counts', () => {
    const r = computeCitationQuality([
      { sourcePointer: '@S1@', quay: '9' },
      { sourcePointer: '@S2@', quay: '9' },
      { sourcePointer: '@S3@', quay: '9' },
      { sourcePointer: '@S4@', quay: 'x' },
    ])
    expect(r!.invalidQuay).toEqual([
      { value: '9', count: 3 },
      { value: 'x', count: 1 },
    ])
  })

  it('case 8: quayValues only count >= 1, sorted by value ASC', () => {
    const r = computeCitationQuality([
      { sourcePointer: '@S1@', quay: '2' },
      { sourcePointer: '@S2@', quay: '0' },
      { sourcePointer: '@S2@', quay: '2' },
      { sourcePointer: '@S3@', quay: '2' },
    ])
    expect(r!.quayValues).toEqual([
      { value: '0', count: 1 },
      { value: '2', count: 3 },
    ])
  })

  it('case 9: invalidQuay sorted localeCompare asc, deterministic across input order', () => {
    const a = computeCitationQuality([
      { sourcePointer: '@S1@', quay: 'zz' },
      { sourcePointer: '@S1@', quay: 'AA' },
      { sourcePointer: '@S2@', quay: 'mm' },
    ])
    const b = computeCitationQuality([
      { sourcePointer: '@S2@', quay: 'mm' },
      { sourcePointer: '@S1@', quay: 'AA' },
      { sourcePointer: '@S1@', quay: 'zz' },
    ])
    expect(a).toEqual(b)
    expect(a!.invalidQuay.map((x) => x.value)).toEqual(['AA', 'mm', 'zz'])
  })

  it('case 10: notes withNote withoutNote', () => {
    const r = computeCitationQuality([
      { sourcePointer: '@S1@', note: 'sumber arsip keluarga' },
      { sourcePointer: '@S2@', note: 'wawancara 1990' },
      { sourcePointer: '@S3@' },
    ])
    expect(r!.notes).toEqual({ withNote: 2, withoutNote: 1 })
  })

  it('case 11: empty note string counted as withoutNote', () => {
    const r = computeCitationQuality([
      { sourcePointer: '@S1@', note: '' },
      { sourcePointer: '@S2@', note: 'isi' },
    ])
    expect(r!.notes).toEqual({ withNote: 1, withoutNote: 1 })
  })

  it('case 12: invariant total = quayValues + missingQuay + invalidQuay', () => {
    const r = computeCitationQuality([
      { sourcePointer: '@S1@', quay: '3' },
      { sourcePointer: '@S1@', quay: '3' },
      { sourcePointer: '@S2@', quay: '7' },
      { sourcePointer: '@S3@', quay: '8' },
      { sourcePointer: '@S4@' },
      { sourcePointer: '@S5@' },
    ])
    const sumValid = r!.quayValues.reduce((s, x) => s + x.count, 0)
    const sumInvalid = r!.invalidQuay.reduce((s, x) => s + x.count, 0)
    expect(r!.total).toBe(sumValid + r!.missingQuay + sumInvalid)
    expect(r!.total).toBe(6)
  })

  it('case 13: determinism across input order, identical output', () => {
    const a = computeCitationQuality([
      { sourcePointer: '@S1@', quay: '1', note: 'n1' },
      { sourcePointer: '@S2@', quay: '3' },
      { sourcePointer: '@S3@', quay: '0', note: 'n2' },
      { sourcePointer: '@S4@' },
    ])
    const b = computeCitationQuality([
      { sourcePointer: '@S4@' },
      { sourcePointer: '@S3@', quay: '0', note: 'n2' },
      { sourcePointer: '@S2@', quay: '3' },
      { sourcePointer: '@S1@', quay: '1', note: 'n1' },
    ])
    expect(a).toEqual(b)
  })

  it('case 14: empty sourcePointer string throws with index', () => {
    expect(() => computeCitationQuality([{ sourcePointer: '' }])).toThrowError(
      /citation-quality\[0\]/
    )
  })

  it('case 15: numeric quay type throws with index', () => {
    expect(() =>
      // @ts-expect-error wrong type on purpose
      computeCitationQuality([{ sourcePointer: '@S1@', quay: 3 }])
    ).toThrowError(/citation-quality\[0\]/)
  })

  it('case 16: numeric note type throws with index', () => {
    expect(() =>
      // @ts-expect-error wrong type on purpose
      computeCitationQuality([{ sourcePointer: '@S1@', note: 1 }])
    ).toThrowError(/citation-quality\[0\]/)
  })

  it('case 17: non-object entry throws with index', () => {
    expect(() =>
      // @ts-expect-error wrong type on purpose
      computeCitationQuality([null])
    ).toThrowError(/citation-quality\[0\]/)
    expect(() =>
      // @ts-expect-error wrong type on purpose
      computeCitationQuality(['@S1@'])
    ).toThrowError(/citation-quality\[0\]/)
  })
})
