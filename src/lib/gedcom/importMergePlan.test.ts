// Pure unit test for the GEDCOM import merge plan (v373 GAP #2): remap xrefs
// to new internal IDs @M<n>@ without collisions, the xrefMap and remap
// pointer, durable matching priority typed EXID then UID then
// REFN with candidate results but no auto-merge, broken input goes into
// skipped without throwing, durable identity extraction from raw
// record lines, and determinism on repeated calls. No DB, no
// I/O, no Date.

import { describe, expect, it } from 'vitest'
import {
  buildMergePlan,
  extractDurableIdentity,
  firstPreferred,
  remapPointer,
} from './importMergePlan'
import type { IncomingRecord, ExistingIdentityIndex } from './importMergePlan'

function existingIndex(overrides: Partial<ExistingIdentityIndex> = {}): ExistingIdentityIndex {
  return {
    byExid: {},
    byUid: {},
    byRefn: {},
    usedIds: [],
    startCounter: 1,
    ...overrides,
  }
}

describe('buildMergePlan remap xref', () => {
  it('every incoming xref gets a new sequential internal ID @M<n>@ with no collisions', () => {
    const incoming: IncomingRecord[] = [
      { source: 'INDI', xref: 'I1' },
      { source: 'INDI', xref: 'I2' },
      { source: 'FAM', xref: 'F1' },
    ]
    const plan = buildMergePlan(incoming, existingIndex())
    expect(plan.entries.map((e) => e.newInternalId)).toEqual(['@M1@', '@M2@', '@M3@'])
    expect(plan.xrefMap).toEqual({ I1: '@M1@', I2: '@M2@', F1: '@M3@' })
    expect(plan.entries.every((e) => e.status === 'NEW')).toBe(true)
  })

  it('a non-1 startCounter is used as the starting number for new IDs', () => {
    const incoming: IncomingRecord[] = [
      { source: 'INDI', xref: 'I1' },
      { source: 'INDI', xref: 'I2' },
    ]
    const plan = buildMergePlan(incoming, existingIndex({ startCounter: 5 }))
    expect(plan.xrefMap).toEqual({ I1: '@M5@', I2: '@M6@' })
  })

  it('existing usedIds are respected, new IDs jump until they are collision-free', () => {
    const incoming: IncomingRecord[] = [{ source: 'INDI', xref: 'I1' }]
    const plan = buildMergePlan(
      incoming,
      existingIndex({ usedIds: ['@M1@', '@M2@', '@M3@'] }),
    )
    expect(plan.xrefMap).toEqual({ I1: '@M4@' })
  })

  it('a durable match does not change the remap: the xref still gets a new ID', () => {
    const incoming: IncomingRecord[] = [
      { source: 'INDI', xref: 'I1', uid: 'UID-SAMA' },
    ]
    const plan = buildMergePlan(
      incoming,
      existingIndex({ byUid: { 'UID-SAMA': 'internal-77' } }),
    )
    expect(plan.xrefMap).toEqual({ I1: '@M1@' })
    expect(plan.entries[0]?.newInternalId).toBe('@M1@')
  })

  it('an xref with spaces is trimmed when entering the xrefMap', () => {
    const plan = buildMergePlan(
      [{ source: 'INDI', xref: '  I9  ' }],
      existingIndex(),
    )
    expect(plan.xrefMap).toEqual({ I9: '@M1@' })
  })
})

describe('remapPointer', () => {
  it('a registered pointer is mapped to a new internal ID', () => {
    const map = { I1: '@M1@', F1: '@M3@' }
    expect(remapPointer('I1', map)).toBe('@M1@')
    expect(remapPointer('F1', map)).toBe('@M3@')
  })

  it('an unregistered pointer comes back as-is, never fabricated', () => {
    const map = { I1: '@M1@' }
    expect(remapPointer('UNKNOWN', map)).toBe('UNKNOWN')
  })
})

describe('durable matching priority', () => {
  it('typed EXID wins over UID and REFN', () => {
    const plan = buildMergePlan(
      [
        {
          source: 'INDI',
          xref: 'I1',
          uid: 'UID-ADA',
          refn: 'REFN-ADA',
          exids: [{ type: 'FamilySearch ID', value: 'FS-1' }],
        },
      ],
      existingIndex({
        byExid: { 'FamilySearch ID::FS-1': 'ex-exid' },
        byUid: { 'UID-ADA': 'ex-uid' },
        byRefn: { 'REFN-ADA': 'ex-refn' },
      }),
    )
    expect(plan.entries[0]?.status).toBe('MATCH_CANDIDATE')
    expect(plan.entries[0]?.matchType).toBe('EXID')
    expect(plan.entries[0]?.matchedExistingId).toBe('ex-exid')
  })

  it('UID wins over REFN when EXID does not match', () => {
    const plan = buildMergePlan(
      [{ source: 'INDI', xref: 'I1', uid: 'UID-ADA', refn: 'REFN-ADA' }],
      existingIndex({
        byUid: { 'UID-ADA': 'ex-uid' },
        byRefn: { 'REFN-ADA': 'ex-refn' },
      }),
    )
    expect(plan.entries[0]?.matchType).toBe('UID')
    expect(plan.entries[0]?.matchedExistingId).toBe('ex-uid')
  })

  it('REFN is used when only REFN matches', () => {
    const plan = buildMergePlan(
      [{ source: 'FAM', xref: 'F1', refn: 'REFN-ADA' }],
      existingIndex({ byRefn: { 'REFN-ADA': 'ex-refn' } }),
    )
    expect(plan.entries[0]?.matchType).toBe('REFN')
    expect(plan.entries[0]?.matchedExistingId).toBe('ex-refn')
  })

  it('the first match in the exids list wins', () => {
    const plan = buildMergePlan(
      [
        {
          source: 'INDI',
          xref: 'I1',
          exids: [
            { type: 'tipe-a', value: 'A-1' },
            { type: 'tipe-b', value: 'B-2' },
          ],
        },
      ],
      existingIndex({
        byExid: { 'tipe-a::A-1': 'pertama', 'tipe-b::B-2': 'kedua' },
      }),
    )
    expect(plan.entries[0]?.matchedExistingId).toBe('pertama')
  })

  it('candidate results without auto-merge: status only from the existing union', () => {
    const plan = buildMergePlan(
      [{ source: 'INDI', xref: 'I1', uid: 'UID-SAMA' }],
      existingIndex({ byUid: { 'UID-SAMA': 'internal-77' } }),
    )
    const statuses = new Set<string>(plan.entries.map((e) => e.status))
    expect(statuses.has('MATCH_CANDIDATE')).toBe(true)
    // Negative test: 'MERGED' is not a member of the MergeEntryStatus union, and
    // that is exactly what is proven never to appear. The set is widened to string
    // so this negative assertion stays type-valid.
    expect(statuses.has('MERGED')).toBe(false)
  })

  it('an EXID without TYPE is not used for matching, status NEW', () => {
    const plan = buildMergePlan(
      [{ source: 'INDI', xref: 'I1', exids: [{ value: 'NILAI-TANPA-TIPE' }] }],
      existingIndex({
        byExid: { 'undefined::NILAI-TANPA-TIPE': 'seharusnya-dilewati' },
      }),
    )
    expect(plan.entries[0]?.status).toBe('NEW')
    expect(plan.entries[0]?.matchedExistingId).toBeUndefined()
  })

  it('an EXID without TYPE can still be MATCH_CANDIDATE via the UID path', () => {
    const plan = buildMergePlan(
      [
        {
          source: 'INDI',
          xref: 'I1',
          uid: 'UID-ADA',
          exids: [{ value: 'NILAI-TANPA-TIPE' }],
        },
      ],
      existingIndex({ byUid: { 'UID-ADA': 'ex-uid' } }),
    )
    expect(plan.entries[0]?.status).toBe('MATCH_CANDIDATE')
    expect(plan.entries[0]?.matchType).toBe('UID')
  })

  it('unknown structures go into extensionPayloads as-is', () => {
    const plan = buildMergePlan(
      [{ source: 'INDI', xref: 'I1', unknownTags: ['_NEW7', '_CUSTOM'] }],
      existingIndex(),
    )
    expect(plan.entries[0]?.extensionPayloads).toEqual(['_NEW7', '_CUSTOM'])
  })
})

describe('broken input without throwing', () => {
  it('a non-array incoming yields one skipped entry with invalid-input', () => {
    const plan = buildMergePlan('bukan-array', existingIndex())
    expect(plan.entries).toHaveLength(1)
    expect(plan.entries[0]?.status).toBe('SKIPPED')
    expect(plan.entries[0]?.skipReason).toBe('invalid-input')
    expect(plan.entries[0]?.newInternalId).toBeUndefined()
    expect(plan.skipped).toHaveLength(1)
    expect(plan.xrefMap).toEqual({})
  })

  it('null and non-object records go into skipped as invalid-record, still in entries', () => {
    const plan = buildMergePlan(
      [null, undefined, 42, { source: 'INDI', xref: 'I1' }],
      existingIndex(),
    )
    expect(plan.entries).toHaveLength(4)
    expect(plan.skipped).toHaveLength(3)
    expect(plan.skipped.every((e) => e.skipReason === 'invalid-record')).toBe(true)
    expect(plan.entries[3]?.status).toBe('NEW')
    expect(plan.entries[3]?.newInternalId).toBe('@M1@')
  })

  it('an unknown source goes into skipped as unknown-source with the xref recorded', () => {
    const plan = buildMergePlan(
      [{ source: 'NOTE', xref: 'N1' } as unknown as IncomingRecord],
      existingIndex(),
    )
    expect(plan.entries[0]?.status).toBe('SKIPPED')
    expect(plan.entries[0]?.skipReason).toBe('unknown-source')
    expect(plan.entries[0]?.incomingXref).toBe('N1')
    expect(plan.skipped).toHaveLength(1)
  })

  it('extreme combinations never throw', () => {
    expect(() => buildMergePlan(undefined, existingIndex())).not.toThrow()
    expect(() => buildMergePlan(null, existingIndex())).not.toThrow()
    expect(() => buildMergePlan(12345, existingIndex())).not.toThrow()
    expect(() => buildMergePlan({}, existingIndex())).not.toThrow()
  })
})

describe('extractDurableIdentity', () => {
  it('level 1 UID and level 1 REFN are extracted from the record lines', () => {
    const identity = extractDurableIdentity([
      '0 @I1@ INDI',
      '1 NAME John /Doe/',
      '1 UID 4444-AAAA-BBBB',
      '1 REFN R-2026-01',
      '1 SEX M',
    ])
    expect(identity.uid).toBe('4444-AAAA-BBBB')
    expect(identity.refn).toBe('R-2026-01')
    expect(identity.exids).toEqual([])
  })

  it('a level 1 EXID with a level 2 TYPE subordinate yields a typed exid', () => {
    const identity = extractDurableIdentity([
      '0 @I1@ INDI',
      '1 EXID FS-123',
      '2 TYPE FamilySearch ID',
    ])
    expect(identity.exids).toEqual([
      { value: 'FS-123', type: 'FamilySearch ID' },
    ])
  })

  it('an EXID without TYPE is still extracted with type undefined', () => {
    const identity = extractDurableIdentity(['1 EXID TANPA-TIPE'])
    expect(identity.exids).toEqual([{ value: 'TANPA-TIPE', type: undefined }])
  })

  it('pendingExidType resets after each EXID and does not leak into the next EXID', () => {
    const identity = extractDurableIdentity([
      '1 EXID A-1',
      '2 TYPE tipe-a',
      '1 EXID B-1',
      '2 TYPE tipe-b',
      '1 EXID C-1',
    ])
    expect(identity.exids).toEqual([
      { value: 'A-1', type: 'tipe-a' },
      { value: 'B-1', type: 'tipe-b' },
      { value: 'C-1', type: undefined },
    ])
  })

  it('broken lines are skipped without throwing: non-numeric level, missing tokens, non-string elements', () => {
    const identity = extractDurableIdentity([
      'BUKAN ANGKA',
      '1',
      42,
      null,
      '1 UID UID-VALID',
    ])
    expect(identity.uid).toBe('UID-VALID')
    expect(identity.exids).toEqual([])
    expect(() => extractDurableIdentity(['x', 1, null])).not.toThrow()
  })

  it('a non-array input yields an empty identity', () => {
    expect(extractDurableIdentity('bukan-array')).toEqual({ exids: [] })
    expect(extractDurableIdentity(null)).toEqual({ exids: [] })
    expect(extractDurableIdentity(undefined)).toEqual({ exids: [] })
  })
})

describe('firstPreferred', () => {
  it('the first filled value wins, undefined and null are skipped', () => {
    expect(firstPreferred([undefined, null, 'ketiga', 'keempat'])).toBe('ketiga')
    expect(firstPreferred(['pertama', 'kedua'])).toBe('pertama')
    expect(firstPreferred([undefined, 2, 3])).toBe(2)
  })

  it('all empty yields undefined', () => {
    expect(firstPreferred([undefined, null])).toBeUndefined()
    expect(firstPreferred([])).toBeUndefined()
  })
})

describe('determinism', () => {
  it('buildMergePlan called again with the same input yields identical results', () => {
    const incoming: Array<IncomingRecord | null> = [
      { source: 'INDI', xref: 'I1', uid: 'U1', exids: [{ type: 't', value: 'V' }] },
      { source: 'FAM', xref: 'F1', refn: 'R1' },
      // Broken lines are inserted deliberately: buildMergePlan(incoming: unknown)
      // it must tolerate it without throwing.
      null,
      { source: 'INDI', xref: 'I2', unknownTags: ['_X'] },
    ]
    const idx = existingIndex({
      byExid: { 't::V': 'ex-1' },
      byUid: { U1: 'ex-2' },
      byRefn: { R1: 'ex-3' },
      usedIds: ['@M9@'],
      startCounter: 8,
    })
    const first = buildMergePlan(incoming, existingIndex({
      byExid: { 't::V': 'ex-1' },
      byUid: { U1: 'ex-2' },
      byRefn: { R1: 'ex-3' },
      usedIds: ['@M9@'],
      startCounter: 8,
    }))
    const second = buildMergePlan(incoming, idx)
    expect(JSON.stringify(second)).toBe(JSON.stringify(first))
    expect(second.xrefMap).toEqual({ I1: '@M8@', F1: '@M10@', I2: '@M11@' })
  })

  it('extractDurableIdentity called again with the same input yields identical results', () => {
    const lines = ['1 UID U-1', '1 EXID E-1', '2 TYPE t-1', '1 REFN R-1']
    expect(JSON.stringify(extractDurableIdentity(lines))).toBe(
      JSON.stringify(extractDurableIdentity(lines)),
    )
  })
})
