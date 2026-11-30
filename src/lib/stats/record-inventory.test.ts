import { describe, expect, it } from 'vitest'
import {
  computeRecordInventory,
  type RecordEntry,
  type RecordKind,
} from './record-inventory'

function entry(recordId: string, kind: RecordKind): RecordEntry {
  return { recordId, kind }
}

describe('computeRecordInventory', () => {
  it('7 kinds mixed at once with correct counts', () => {
    const result = computeRecordInventory([
      entry('I1', 'person'),
      entry('I2', 'person'),
      entry('I3', 'person'),
      entry('F1', 'family'),
      entry('F2', 'family'),
      entry('S1', 'source'),
      entry('M1', 'media'),
      entry('N1', 'note'),
      entry('R1', 'repository'),
      entry('L1', 'location'),
    ])
    expect(result.persons).toBe(3)
    expect(result.families).toBe(2)
    expect(result.sources).toBe(1)
    expect(result.media).toBe(1)
    expect(result.notes).toBe(1)
    expect(result.repositories).toBe(1)
    expect(result.locations).toBe(1)
    expect(result.core).toBe(5)
    expect(result.enrichment).toBe(5)
    expect(result.total).toBe(10)
    expect(result.densityPer100).toBe(166.7)
  })

  it('core = persons + families', () => {
    const result = computeRecordInventory([
      entry('I1', 'person'),
      entry('I2', 'person'),
      entry('I3', 'person'),
      entry('I4', 'person'),
      entry('F1', 'family'),
      entry('F2', 'family'),
      entry('F3', 'family'),
    ])
    expect(result.persons).toBe(4)
    expect(result.families).toBe(3)
    expect(result.core).toBe(7)
  })

  it('enrichment = sum of the 5 categories', () => {
    const result = computeRecordInventory([
      entry('S1', 'source'),
      entry('S2', 'source'),
      entry('M1', 'media'),
      entry('N1', 'note'),
      entry('N2', 'note'),
      entry('N3', 'note'),
      entry('R1', 'repository'),
      entry('R2', 'repository'),
      entry('R3', 'repository'),
      entry('R4', 'repository'),
      entry('L1', 'location'),
    ])
    expect(result.sources).toBe(2)
    expect(result.media).toBe(1)
    expect(result.notes).toBe(3)
    expect(result.repositories).toBe(4)
    expect(result.locations).toBe(1)
    expect(result.enrichment).toBe(11)
  })

  it('normal density rounded to 1 decimal: 3 enrichment over 7 persons = 42.9', () => {
    const result = computeRecordInventory([
      entry('I1', 'person'),
      entry('I2', 'person'),
      entry('I3', 'person'),
      entry('I4', 'person'),
      entry('I5', 'person'),
      entry('I6', 'person'),
      entry('I7', 'person'),
      entry('S1', 'source'),
      entry('M1', 'media'),
      entry('N1', 'note'),
    ])
    expect(result.persons).toBe(7)
    expect(result.enrichment).toBe(3)
    expect(result.densityPer100).toBe(42.9)
  })

  it('0 persons with positive enrichment yields densityPer100 null', () => {
    const result = computeRecordInventory([
      entry('F1', 'family'),
      entry('S1', 'source'),
      entry('M1', 'media'),
    ])
    expect(result.persons).toBe(0)
    expect(result.enrichment).toBe(2)
    expect(result.densityPer100).toBeNull()
  })

  it('empty input yields all counts 0 and densityPer100 null', () => {
    const result = computeRecordInventory([])
    expect(result).toEqual({
      persons: 0,
      families: 0,
      core: 0,
      sources: 0,
      media: 0,
      notes: 0,
      repositories: 0,
      locations: 0,
      enrichment: 0,
      total: 0,
      densityPer100: null,
    })
  })

  it('total = core + enrichment', () => {
    const result = computeRecordInventory([
      entry('I1', 'person'),
      entry('F1', 'family'),
      entry('S1', 'source'),
      entry('N1', 'note'),
      entry('L1', 'location'),
    ])
    expect(result.total).toBe(result.core + result.enrichment)
    expect(result.total).toBe(5)
  })

  it('duplicate recordId valid and still counted per entry', () => {
    const result = computeRecordInventory([
      entry('I1', 'person'),
      entry('I1', 'person'),
      entry('I1', 'person'),
    ])
    expect(result.persons).toBe(3)
    expect(result.core).toBe(3)
    expect(result.total).toBe(3)
  })

  it('an unknown kind throws an Error with index', () => {
    expect(() =>
      computeRecordInventory([
        entry('I1', 'person'),
        entry('X1', 'artifact' as RecordKind),
      ]),
    ).toThrowError(/record-inventory.*index 1.*is not one of the 7 enum values/)
  })

  it('a non-string kind throws an Error with index', () => {
    expect(() =>
      computeRecordInventory([
        { recordId: 'I1', kind: 7 },
      ]),
    ).toThrowError(/record-inventory.*index 0.*kind must be a string/)
  })

  it('empty recordId throws an Error with index', () => {
    expect(() =>
      computeRecordInventory([entry('', 'person')]),
    ).toThrowError(
      /record-inventory.*index 0.*recordId must not be an empty string/,
    )
  })

  it('a non-string recordId throws an Error with index', () => {
    expect(() =>
      computeRecordInventory([{ recordId: 42, kind: 'person' }]),
    ).toThrowError(/record-inventory.*index 0.*recordId must be a string/)
  })

  it('non-object entry throws an Error with index', () => {
    expect(() =>
      computeRecordInventory([
        entry('I1', 'person'),
        'person' as unknown as RecordEntry,
      ]),
    ).toThrowError(/record-inventory.*index 1.*is not an object/)
  })

  it('non-array entries throws an Error', () => {
    expect(() =>
      computeRecordInventory('bukan array' as unknown),
    ).toThrowError(/record-inventory: input entries must be an array/)
  })

  it('determinism: two different input orders yield an identical object', () => {
    const a = computeRecordInventory([
      entry('S1', 'source'),
      entry('I1', 'person'),
      entry('F1', 'family'),
      entry('I2', 'person'),
      entry('M1', 'media'),
    ])
    const b = computeRecordInventory([
      entry('M1', 'media'),
      entry('I2', 'person'),
      entry('F1', 'family'),
      entry('S1', 'source'),
      entry('I1', 'person'),
    ])
    expect(a).toEqual(b)
  })

  it('output field order stays per contract', () => {
    const result = computeRecordInventory([entry('I1', 'person')])
    expect(Object.keys(result)).toEqual([
      'persons',
      'families',
      'core',
      'sources',
      'media',
      'notes',
      'repositories',
      'locations',
      'enrichment',
      'total',
      'densityPer100',
    ])
  })
})
