import { describe, expect, it } from 'vitest'

import { EVENT_KINDS, makeEvent } from './genealogical-event'

describe('makeEvent (v419 AC4)', () => {
  it('creates a valid event with id, kind, verbatim date, place, and calendarSystem', () => {
    const ev = makeEvent({
      id: 'evt-001',
      kind: 'BIRT',
      date: '12 Agustus 1901',
      place: 'Kec. Sukajadi, Kota Bandung, Jawa Barat',
      calendarSystem: 'GREGORIAN',
    })
    expect(ev).toEqual({
      id: 'evt-001',
      kind: 'BIRT',
      date: '12 Agustus 1901',
      place: 'Kec. Sukajadi, Kota Bandung, Jawa Barat',
      calendarSystem: 'GREGORIAN',
      dualDate: undefined,
    })
  })

  it.each(['BIRT', 'DEAT', 'MARR'] as const)(
    'accepts a valid kind %s',
    (kind) => {
      const ev = makeEvent({ id: `e-${kind}`, kind, date: '1900' })
      expect(ev.kind).toBe(kind)
    },
  )

  it('accepts every CalendarSystem from the existing union without duplication', () => {
    for (const calendarSystem of [
      'GREGORIAN',
      'JULIAN',
      'FRENCH_R',
      'HEBREW',
      'DUAL',
    ] as const) {
      const ev = makeEvent({ id: 'e-cal', kind: 'MARR', date: '1793', calendarSystem })
      expect(ev.calendarSystem).toBe(calendarSystem)
    }
  })

  it('defaults calendarSystem to GREGORIAN when not provided', () => {
    const ev = makeEvent({ id: 'e-def', kind: 'DEAT', date: '1 Jan 1850' })
    expect(ev.calendarSystem).toBe('GREGORIAN')
  })

  it.each(['BAPM', 'birt', '', '  '])('rejects an invalid kind %j with a clear message', (kind) => {
    expect(() => makeEvent({ id: 'e-bad', kind, date: '1900' })).toThrow(Error)
    try {
      makeEvent({ id: 'e-bad', kind, date: '1900' })
    } catch (err) {
      expect((err as Error).message).toMatch(/event kind/i)
    }
  })

  it.each(['', '   ', undefined])('rejects an empty date %j', (date) => {
    expect(() => makeEvent({ id: 'e-date', kind: 'BIRT', date: date as string })).toThrow(/event date is required/i)
  })

  it.each(['', '   ', undefined])('rejects an empty id %j', (id) => {
    expect(() => makeEvent({ id: id as string, kind: 'MARR', date: '1900' })).toThrow(/event id is required/i)
  })

  it('EVENT_KINDS contains exactly 3 GEDCOM codes', () => {
    expect(EVENT_KINDS).toHaveLength(3)
  })
})
