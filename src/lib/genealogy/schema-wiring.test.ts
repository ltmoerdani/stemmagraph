import { describe, expect, it } from 'vitest'

import type { GenealogicalDate } from './genealogical-date'
import { parseGenealogicalDate } from './genealogical-date'
import { makeEvent } from './event-model'
import {
  eventToRow,
  linkToRow,
  rowToEvent,
  rowToLink,
  type GenealogicalLink,
} from './schema-wiring'

const exact1900: GenealogicalDate = { modifier: 'exact', year: 1900, quality: null }

describe('eventToRow + rowToEvent round-trip', () => {
  it('case 1: a complete event (exact date + place) round-trips without loss', () => {
    const event = makeEvent('BIRT', exact1900, 'Bandung')
    const row = eventToRow(event, 'member-1')
    expect(row).toEqual({
      memberId: 'member-1',
      type: 'BIRT',
      dateGed: JSON.stringify(exact1900),
      place: 'Bandung',
    })
    expect(rowToEvent(row)).toEqual(event)
  })

  it('case 2: date ABT 1850 round-trips through JSON', () => {
    const event = makeEvent('DEAT', parseGenealogicalDate('ABT 1850'))
    const row = eventToRow(event, 'm2')
    expect(rowToEvent(row)).toEqual(event)
  })

  it('case 3: date range BET 1900 AND 1910 round-trips', () => {
    const event = makeEvent('MARR', parseGenealogicalDate('BET 1900 AND 1910'), 'Surabaya')
    const row = eventToRow(event, 'm3')
    expect(rowToEvent(row)).toEqual(event)
  })

  it('case 4: a free phrase round-trips whole', () => {
    const event = makeEvent('BIRT', parseGenealogicalDate('pada musim hujan 1901'))
    expect(rowToEvent(eventToRow(event, 'm4'))).toEqual(event)
  })

  it('case 5: round-trip without mutating other memberId', () => {
    const row = eventToRow(makeEvent('MARR'), 'm5')
    expect(Object.keys(row).sort()).toEqual(['dateGed', 'memberId', 'place', 'type'])
  })
})

describe('event row edge cases', () => {
  it('case 6: a null date is stored as null and comes back null', () => {
    const row = eventToRow(makeEvent('BIRT', null, 'Solo'), 'm6')
    expect(row.dateGed).toBeNull()
    const back = rowToEvent(row)
    expect(back?.date).toBeNull()
    expect(back?.place).toBe('Solo')
  })

  it('case 7: a null place is stored as null and comes back null', () => {
    const row = eventToRow(makeEvent('DEAT', exact1900), 'm7')
    expect(row.place).toBeNull()
    expect(rowToEvent(row)?.place).toBeNull()
  })

  it('case 8: a type outside the list (BAPM) yields null', () => {
    expect(rowToEvent({ type: 'BAPM', dateGed: null, place: null })).toBeNull()
  })

  it('case 9: a case-sensitive type (birt) yields null', () => {
    expect(rowToEvent({ type: 'birt', dateGed: null, place: null })).toBeNull()
  })

  it('case 10: an old non-JSON dateGed text is parsed via parseGenealogicalDate', () => {
    const back = rowToEvent({ type: 'BIRT', dateGed: 'ABT 1900', place: null })
    expect(back?.date).toEqual(parseGenealogicalDate('ABT 1900'))
    expect(back?.date?.modifier).toBe('about')
  })

  it('case 11: an empty dateGed string yields a null date', () => {
    expect(rowToEvent({ type: 'BIRT', dateGed: '', place: null })?.date).toBeNull()
  })
})

describe('linkToRow + rowToLink', () => {
  it('case 12: BIRTH link round-trips', () => {
    const link: GenealogicalLink = { childId: 'c1', parentId: 'p1', pedi: 'BIRTH' }
    const row = linkToRow(link)
    expect(row).toEqual({ childId: 'c1', parentId: 'p1', type: 'BIRTH' })
    expect(rowToLink(row)).toEqual({ childId: 'c1', parentId: 'p1', type: 'BIRTH' })
  })

  it('case 13: pedi sealed becomes OTHER, raw available intact', () => {
    const link: GenealogicalLink = { childId: 'c2', parentId: 'p2', pedi: 'sealed' }
    expect(linkToRow(link).type).toBe('OTHER')
    // raw intact: the original value is not changed by the mapping
    expect(link.pedi).toBe('sealed')
  })

  it('case 14: the lowercase birth variant stays OTHER', () => {
    expect(linkToRow({ childId: 'c3', parentId: 'p3', pedi: 'birth' }).type).toBe('OTHER')
  })

  it('case 15: rowToLink with a type outside the list yields null', () => {
    expect(rowToLink({ childId: 'c4', parentId: 'p4', type: 'SEALED' })).toBeNull()
  })

  it('case 16: rowToLink ADOPTED round-trips', () => {
    const row = linkToRow({ childId: 'c5', parentId: 'p5', pedi: 'ADOPTED' })
    expect(rowToLink(row)).toEqual({ childId: 'c5', parentId: 'p5', type: 'ADOPTED' })
  })
})
