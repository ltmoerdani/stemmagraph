import { describe, expect, it } from 'vitest'

import { EVENT_TYPES, makeEvent } from './event-model'
import { mapPediToRelationship, makePartnerRelation } from './relationship'

describe('makeEvent', () => {
  it.each(['BIRT', 'DEAT', 'MARR'] as const)(
    'accepts a valid type %s with date and place',
    (type) => {
      const date = { modifier: 'exact' as const, year: 1900 }
      const ev = makeEvent(type, date, 'Bandung, Jawa Barat')
      expect(ev).toEqual({ type, date, place: 'Bandung, Jawa Barat' })
    },
  )

  it('rejects a type outside the list by throwing Error', () => {
    expect(() => makeEvent('BAPM')).toThrow()
  })

  it('rejects a lowercase type (case-sensitive)', () => {
    expect(() => makeEvent('birt')).toThrow()
  })

  it('allows a null date', () => {
    const ev = makeEvent('DEAT', null, 'Jakarta')
    expect(ev.date).toBeNull()
  })

  it('allows a null place', () => {
    const ev = makeEvent('MARR', null, null)
    expect(ev.place).toBeNull()
  })

  it('stores place verbatim including commas and punctuation', () => {
    const raw = 'Kec. Sukajadi, Kota Bandung, Jawa Barat 40162; Indonesia.'
    const ev = makeEvent('BIRT', null, raw)
    expect(ev.place).toBe(raw)
    expect(ev.place).not.toContain(' || ')
  })

  it('EVENT_TYPES contains exactly 3 types', () => {
    expect(EVENT_TYPES).toHaveLength(3)
  })
})

describe('mapPediToRelationship', () => {
  it.each(['BIRTH', 'ADOPTED', 'FOSTER'] as const)(
    'maps %s to itself',
    (pedi) => {
      expect(mapPediToRelationship(pedi)).toEqual({
        type: pedi,
        raw: pedi,
      })
    },
  )

  it('maps sealed to OTHER with raw intact', () => {
    expect(mapPediToRelationship('sealed')).toEqual({
      type: 'OTHER',
      raw: 'sealed',
    })
  })

  it('maps Sealed (initial capital) to OTHER with raw intact', () => {
    expect(mapPediToRelationship('Sealed')).toEqual({
      type: 'OTHER',
      raw: 'Sealed',
    })
  })

  it('maps a random case variant to OTHER with raw intact', () => {
    expect(mapPediToRelationship('bIrTh')).toEqual({
      type: 'OTHER',
      raw: 'bIrTh',
    })
  })

  it('maps an empty string to OTHER with raw intact', () => {
    expect(mapPediToRelationship('')).toEqual({ type: 'OTHER', raw: '' })
  })
})

describe('makePartnerRelation', () => {
  it('returns a partner relation with type PARTNER', () => {
    const rel = makePartnerRelation('p1', 'p2')
    expect(rel).toEqual({ partners: ['p1', 'p2'], type: 'PARTNER' })
  })

  it('one person may appear in two different relations without conflict', () => {
    const r1 = makePartnerRelation('p1', 'p2')
    const r2 = makePartnerRelation('p1', 'p3')
    expect(r1.partners).toEqual(['p1', 'p2'])
    expect(r2.partners).toEqual(['p1', 'p3'])
    expect(r1).not.toEqual(r2)
  })
})
