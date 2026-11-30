import { describe, expect, it } from 'vitest'
import { computeSourceRecordStats } from './source-record-stats'

describe('computeSourceRecordStats', () => {
  it('case a: both inputs empty yield null', () => {
    expect(computeSourceRecordStats({ sources: [], citations: [] })).toBeNull()
  })

  it('case b: empty sources but citations present still processed, all citations dangling', () => {
    const r = computeSourceRecordStats({
      sources: [],
      citations: [{ sourcePointer: '@S1@' }, { sourcePointer: '@S2@' }],
    })
    expect(r).not.toBeNull()
    expect(r!.totalSources).toBe(0)
    expect(r!.danglingCitations).toBe(2)
  })

  it('case c: basic counts per bucket', () => {
    const sources = [
      { xref: '@S1@' },
      { xref: '@S2@' },
      { xref: '@S3@' },
      { xref: '@S4@' },
      { xref: '@S5@' },
    ]
    const citations = [
      { sourcePointer: '@S2@' },
      { sourcePointer: '@S3@' }, { sourcePointer: '@S3@' }, { sourcePointer: '@S3@' },
      ...Array.from({ length: 5 }, () => ({ sourcePointer: '@S4@' })),
      ...Array.from({ length: 10 }, () => ({ sourcePointer: '@S5@' })),
    ]
    const r = computeSourceRecordStats({ sources, citations })
    expect(r!.buckets).toEqual({ zero: 1, one: 1, twoToFour: 1, fiveToNine: 1, tenPlus: 1 })
    expect(r!.totalSources).toBe(5)
  })

  it('case d: orphan xrefs sorted localeCompare ASC', () => {
    const r = computeSourceRecordStats({
      sources: [{ xref: '@S9@' }, { xref: '@S1@' }, { xref: '@S5@' }],
      citations: [],
    })
    expect(r!.orphanXrefs).toEqual(['@S1@', '@S5@', '@S9@'])
    expect(r!.buckets.zero).toBe(3)
  })

  it('case e: dangling citations counted, not a crash', () => {
    const r = computeSourceRecordStats({
      sources: [{ xref: '@S1@' }],
      citations: [{ sourcePointer: '@S1@' }, { sourcePointer: '@SX@' }],
    })
    expect(r!.danglingCitations).toBe(1)
    expect(r!.buckets.one).toBe(1)
  })

  it('case f: duplicate xrefs in sources deduped, the first wins', () => {
    const r = computeSourceRecordStats({
      sources: [{ xref: '@S1@', note: 'pertama' }, { xref: '@S1@', note: '' }],
      citations: [{ sourcePointer: '@S1@' }],
    })
    expect(r!.totalSources).toBe(1)
    expect(r!.notes.withNote).toBe(1)
  })

  it('case g: note only counted in withNote and noteCount', () => {
    const r = computeSourceRecordStats({
      sources: [{ xref: '@S1@', note: 'sumber wajib pajak' }, { xref: '@S2@' }],
      citations: [],
    })
    expect(r!.notes).toEqual({ withNote: 1, withoutNote: 1, noteCount: 1, snoteCount: 0, totalNotes: 1 })
  })

  it('case h: snote only counted in withNote and snoteCount', () => {
    const r = computeSourceRecordStats({
      sources: [{ xref: '@S1@', snote: 'structured' }],
      citations: [],
    })
    expect(r!.notes.snoteCount).toBe(1)
    expect(r!.notes.noteCount).toBe(0)
    expect(r!.notes.totalNotes).toBe(1)
    expect(r!.notes.withNote).toBe(1)
  })

  it('case i: both note and snote on one source', () => {
    const r = computeSourceRecordStats({
      sources: [{ xref: '@S1@', note: 'a', snote: 'b' }],
      citations: [],
    })
    expect(r!.notes).toEqual({ withNote: 1, withoutNote: 0, noteCount: 1, snoteCount: 1, totalNotes: 2 })
  })

  it('case j: an empty note string counted without a note', () => {
    const r = computeSourceRecordStats({
      sources: [{ xref: '@S1@', note: '' }, { xref: '@S2@', snote: '' }],
      citations: [],
    })
    expect(r!.notes.withNote).toBe(0)
    expect(r!.notes.withoutNote).toBe(2)
    expect(r!.notes.totalNotes).toBe(0)
  })

  it('case k: tenPlus bucket with threshold 10', () => {
    const citations = Array.from({ length: 10 }, () => ({ sourcePointer: '@S1@' }))
    const r = computeSourceRecordStats({ sources: [{ xref: '@S1@' }], citations })
    expect(r!.buckets.tenPlus).toBe(1)
    expect(r!.buckets.fiveToNine).toBe(0)
  })

  it('case l: fiveToNine bucket with upper threshold 9', () => {
    const citations = Array.from({ length: 9 }, () => ({ sourcePointer: '@S1@' }))
    const r = computeSourceRecordStats({ sources: [{ xref: '@S1@' }], citations })
    expect(r!.buckets.fiveToNine).toBe(1)
    expect(r!.buckets.tenPlus).toBe(0)
  })

  it('case m: throws when input is not an object', () => {
    expect(() => computeSourceRecordStats(null as unknown as never)).toThrow(/input is not an object/)
    expect(() => computeSourceRecordStats([1] as unknown as never)).toThrow(/input is not an object/)
  })

  it('case n: throws when sources is not an array', () => {
    expect(() => computeSourceRecordStats({ sources: 'x', citations: [] } as never)).toThrow(/sources: payload is not an array/)
  })

  it('case o: throws when citations is not an array', () => {
    expect(() => computeSourceRecordStats({ sources: [], citations: 5 } as never)).toThrow(/citations: payload is not an array/)
  })

  it('case p: throws when xref is not a string or is empty, with index', () => {
    expect(() => computeSourceRecordStats({ sources: [{ xref: 1 }], citations: [] } as never)).toThrow(/source-record-stats\[0\]\.xref: not a string/)
    expect(() => computeSourceRecordStats({ sources: [{ xref: '' }], citations: [] })).toThrow(/source-record-stats\[0\]\.xref: empty/)
  })

  it('case q: throws when sourcePointer is not a string or is empty', () => {
    expect(() => computeSourceRecordStats({ sources: [], citations: [{ sourcePointer: null }] } as never)).toThrow(/source-record-stats\[0\]\.sourcePointer: not a string/)
    expect(() => computeSourceRecordStats({ sources: [], citations: [{ sourcePointer: '' }] })).toThrow(/source-record-stats\[0\]\.sourcePointer: empty/)
  })

  it('case r: throws when note is not a string', () => {
    expect(() => computeSourceRecordStats({ sources: [{ xref: '@S1@', note: 7 }], citations: [] } as never)).toThrow(/source-record-stats\[0\]\.note: not a string/)
    expect(() => computeSourceRecordStats({ sources: [{ xref: '@S1@', snote: {} }], citations: [] } as never)).toThrow(/source-record-stats\[0\]\.snote: not a string/)
  })

  it('case s: deterministic, a different input order yields the same result', () => {
    const a = computeSourceRecordStats({
      sources: [{ xref: '@S1@', note: 'n' }, { xref: '@S2@' }],
      citations: [{ sourcePointer: '@S1@' }, { sourcePointer: '@S2@' }, { sourcePointer: '@S2@' }],
    })
    const b = computeSourceRecordStats({
      sources: [{ xref: '@S2@' }, { xref: '@S1@', note: 'n' }],
      citations: [{ sourcePointer: '@S2@' }, { sourcePointer: '@S1@' }, { sourcePointer: '@S2@' }],
    })
    expect(a).toEqual(b)
  })

  it('case t: duplicate citations to the same source raise the bucket correctly', () => {
    const citations = Array.from({ length: 4 }, () => ({ sourcePointer: '@S1@' }))
    const r = computeSourceRecordStats({ sources: [{ xref: '@S1@' }], citations })
    expect(r!.buckets.twoToFour).toBe(1)
  })

  it('case u: percentage per bucket against totalSources', () => {
    const sources = [
      { xref: '@S1@' },
      { xref: '@S2@' },
      { xref: '@S3@' },
      { xref: '@S4@' },
    ]
    const citations = [
      { sourcePointer: '@S2@' },
      { sourcePointer: '@S3@' }, { sourcePointer: '@S3@' }, { sourcePointer: '@S3@' },
      ...Array.from({ length: 10 }, () => ({ sourcePointer: '@S4@' })),
    ]
    const r = computeSourceRecordStats({ sources, citations })
    expect(r!.totalSources).toBe(4)
    expect(r!.bucketPercentages).toEqual({
      zero: 25,
      one: 25,
      twoToFour: 25,
      fiveToNine: 0,
      tenPlus: 25,
    })
  })

  it('case v: percentage rounded to 2 decimals', () => {
    const sources = Array.from({ length: 3 }, (_, i) => ({ xref: `@S${i + 1}@` }))
    const r = computeSourceRecordStats({
      sources,
      citations: [{ sourcePointer: '@S1@' }],
    })
    expect(r!.bucketPercentages.zero).toBeCloseTo(66.67, 2)
    expect(r!.bucketPercentages.one).toBeCloseTo(33.33, 2)
    expect(r!.bucketPercentages.twoToFour).toBe(0)
  })

  it('case w: percentWithNote per the v377c semantics', () => {
    const r = computeSourceRecordStats({
      sources: [
        { xref: '@S1@', note: 'a' },
        { xref: '@S2@', snote: 'b' },
        { xref: '@S3@' },
        { xref: '@S4@', note: '' },
      ],
      citations: [],
    })
    expect(r!.notes.withNote).toBe(2)
    expect(r!.percentWithNote).toBe(50)
  })

  it('case x: avgNotesPerSource = totalNotes / totalSources rounded to 2 decimals', () => {
    const r = computeSourceRecordStats({
      sources: [
        { xref: '@S1@', note: 'a', snote: 'b' },
        { xref: '@S2@', note: 'c' },
        { xref: '@S3@' },
      ],
      citations: [],
    })
    expect(r!.notes.totalNotes).toBe(3)
    expect(r!.avgNotesPerSource).toBe(1)
  })

  it('case y: fractional avgNotesPerSource rounded to 2 decimals', () => {
    const r = computeSourceRecordStats({
      sources: [{ xref: '@S1@', note: 'a', snote: 'b' }],
      citations: [],
    })
    expect(r!.notes.totalNotes).toBe(2)
    expect(r!.avgNotesPerSource).toBeCloseTo(2, 2)
  })

  it('case z: zero totalSources, derived metrics safe without NaN', () => {
    const r = computeSourceRecordStats({
      sources: [],
      citations: [{ sourcePointer: '@SX@' }],
    })
    expect(r).not.toBeNull()
    expect(r!.totalSources).toBe(0)
    expect(r!.bucketPercentages).toEqual({ zero: 0, one: 0, twoToFour: 0, fiveToNine: 0, tenPlus: 0 })
    expect(r!.percentWithNote).toBe(0)
    expect(r!.avgNotesPerSource).toBe(0)
  })
})
