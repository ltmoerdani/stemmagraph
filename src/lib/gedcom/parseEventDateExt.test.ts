// parseEventDateExt unit test (v459 phase 1): FROM/TO period, INT phrase,
// and the delegation guarantee that shapes already handled by parseEventDate
// do not change behaviour.
import { describe, it, expect } from 'vitest'
import {
  parseEventDateExt,
  dateSubstructureViolation,
  type ParsedEventDateCal,
} from './parseEventDateExt'
import type { ParsedEventDateExt as Ext } from './parseEventDateExt'

/** Small type guard for CALENDAR tests. */
function dateKindIsCal(r: Ext): r is ParsedEventDateCal {
  return r.dateKind === 'CALENDAR'
}

describe('parseEventDateExt: FROM/TO period', () => {
  it('FROM x TO y valid, produces a PERIOD on both sides', () => {
    const r = parseEventDateExt('FROM 1900 TO 1910')
    expect(r.dateKind).toBe('PERIOD')
    if (r.dateKind === 'PERIOD') {
      expect(r.from).toEqual({ year: 1900 })
      expect(r.to).toEqual({ year: 1910 })
      expect(r.originalDateString).toBe('FROM 1900 TO 1910')
    }
  })

  it('FROM with a full day-month-year', () => {
    const r = parseEventDateExt('FROM 12 JAN 1900 TO 3 MAR 1905')
    expect(r.dateKind).toBe('PERIOD')
    if (r.dateKind === 'PERIOD') {
      expect(r.from).toEqual({ year: 1900, month: 1, day: 12 })
      expect(r.to).toEqual({ year: 1905, month: 3, day: 3 })
    }
  })

  it('FROM only yields a PERIOD with to null', () => {
    const r = parseEventDateExt('FROM 1900')
    expect(r.dateKind).toBe('PERIOD')
    if (r.dateKind === 'PERIOD') {
      expect(r.from).toEqual({ year: 1900 })
      expect(r.to).toBeNull()
    }
  })

  it('TO only yields a PERIOD with from null', () => {
    const r = parseEventDateExt('TO 1910')
    expect(r.dateKind).toBe('PERIOD')
    if (r.dateKind === 'PERIOD') {
      expect(r.from).toBeNull()
      expect(r.to).toEqual({ year: 1910 })
    }
  })

  it('an invalid side (BET inside FROM) falls back to ABOUT without inventing', () => {
    const r = parseEventDateExt('FROM BET 1900 AND 1901 TO 1910')
    expect(r.dateKind).toBe('ABOUT')
    if (r.dateKind === 'ABOUT') {
      expect(r.originalDateString).toBe('FROM BET 1900 AND 1901 TO 1910')
    }
  })

  it('an impossible date on the TO side falls back to ABOUT', () => {
    const r = parseEventDateExt('FROM 1900 TO 31 FEB 1901')
    expect(r.dateKind).toBe('ABOUT')
  })

  it('keywords are case-insensitive', () => {
    const r = parseEventDateExt('from 1900 to 1910')
    expect(r.dateKind).toBe('PERIOD')
    if (r.dateKind === 'PERIOD') {
      expect(r.from).toEqual({ year: 1900 })
      expect(r.to).toEqual({ year: 1910 })
    }
  })
})

describe('parseEventDateExt: phrase INT', () => {
  it('INT yields PHRASE verbatim', () => {
    const r = parseEventDateExt('INT 2 SEP 1739 (Baptism)')
    expect(r.dateKind).toBe('PHRASE')
    if (r.dateKind === 'PHRASE') {
      expect(r.phrase).toBe('2 SEP 1739 (Baptism)')
      expect(r.originalDateString).toBe('INT 2 SEP 1739 (Baptism)')
    }
  })

  it('the original phrase capitalization is preserved', () => {
    const r = parseEventDateExt('INT Tahun Tak Diketahui')
    expect(r.dateKind).toBe('PHRASE')
    if (r.dateKind === 'PHRASE') {
      expect(r.phrase).toBe('Tahun Tak Diketahui')
    }
  })
})

describe('parseEventDateExt: delegasi ke parseEventDate', () => {
  it('EXACT is unchanged', () => {
    const r = parseEventDateExt('12 JAN 1900')
    expect(r.dateKind).toBe('EXACT')
    if (r.dateKind === 'EXACT') {
      expect(r.year).toBe(1900)
      expect(r.month).toBe(1)
      expect(r.day).toBe(12)
    }
  })

  it('ABT stays ABOUT', () => {
    const r = parseEventDateExt('ABT 1900')
    expect(r.dateKind).toBe('ABOUT')
  })

  it('BET..AND stays the existing RANGE', () => {
    const r = parseEventDateExt('BET 1900 AND 1910')
    expect(r.dateKind).toBe('RANGE')
    if (r.dateKind === 'RANGE') {
      expect(r.from).toEqual({ year: 1900 })
      expect(r.to).toEqual({ year: 1910 })
    }
  })

  it('garbage input falls back to ABOUT without throwing', () => {
    const r = parseEventDateExt('tidak jelas')
    expect(r.dateKind).toBe('ABOUT')
  })
})

describe('parseEventDateExt: calendar, epoch, extTag (v459b AC3)', () => {
  it('JULIAN with the @#D@ escape is detected, body verbatim', () => {
    const r = parseEventDateExt('@#DJULIAN@ 12 JAN 1900')
    expect(r.dateKind).toBe('CALENDAR')
    if (r.dateKind === 'CALENDAR') {
      expect(r.calendar).toBe('JULIAN')
      expect(r.unknownCalendar).toBe(false)
      expect(r.epoch).toBeUndefined()
      expect(r.body).toBe('12 JAN 1900')
      expect(r.components).toEqual({ year: 1900, month: 1, day: 12 })
    }
  })

  it('plain-form HEBREW, body kept without month mapping', () => {
    const r = parseEventDateExt('HEBREW TSH 5690')
    expect(r.dateKind).toBe('CALENDAR')
    if (dateKindIsCal(r)) {
      expect(r.calendar).toBe('HEBREW')
      expect(r.body).toBe('TSH 5690')
      expect(r.components).toBeUndefined()
      expect(r.issues).toBeUndefined()
    }
  })

  it('a BCE epoch is separated from the body', () => {
    const r = parseEventDateExt('@#DJULIAN@ 12 JAN 100 BCE')
    expect(r.dateKind).toBe('CALENDAR')
    if (r.dateKind === 'CALENDAR') {
      expect(r.calendar).toBe('JULIAN')
      expect(r.epoch).toBe('BCE')
      expect(r.body).toBe('12 JAN 100')
      expect(r.components).toEqual({ year: 100, month: 1, day: 12 })
    }
  })

  it('an underscore extTag calendar is flagged UNKNOWN_CALENDAR without throwing', () => {
    const r = parseEventDateExt('_MYCAL 1900')
    expect(r.dateKind).toBe('CALENDAR')
    if (dateKindIsCal(r)) {
      expect(r.calendar).toBe('_MYCAL')
      expect(r.unknownCalendar).toBe(true)
      expect(r.issues).toContain('UNKNOWN_CALENDAR')
    }
  })

  it('an unofficial calendar escape @#DXTAG@ is also UNKNOWN_CALENDAR', () => {
    const r = parseEventDateExt('@#DXTAG@ 1900')
    expect(r.dateKind).toBe('CALENDAR')
    if (dateKindIsCal(r)) {
      expect(r.calendar).toBe('XTAG')
      expect(r.unknownCalendar).toBe(true)
    }
  })

  it('other keywords are not treated as calendars (FROM/TO/INT regression)', () => {
    expect(parseEventDateExt('FROM 1900 TO 1910').dateKind).toBe('PERIOD')
    expect(parseEventDateExt('FROM 1900').dateKind).toBe('PERIOD')
    expect(parseEventDateExt('TO 1910').dateKind).toBe('PERIOD')
    expect(parseEventDateExt('INT suatu saat').dateKind).toBe('PHRASE')
    expect(parseEventDateExt('12 JAN 1900').dateKind).toBe('EXACT')
  })
})

describe('dateSubstructureViolation: TIME on DatePeriod is rejected (v459b AC4)', () => {
  it('TIME on a PERIOD yields a structured violation', () => {
    const parsed = parseEventDateExt('FROM 1900 TO 1910')
    expect(dateSubstructureViolation(parsed, true)).toBe('TIME_ON_PERIOD')
  })

  it('TIME on EXACT is valid (DateExact may carry TIME)', () => {
    const parsed = parseEventDateExt('12 JAN 1900')
    expect(dateSubstructureViolation(parsed, true)).toBeNull()
  })

  it('without TIME there is no violation at all', () => {
    const parsed = parseEventDateExt('FROM 1900 TO 1910')
    expect(dateSubstructureViolation(parsed, false)).toBeNull()
  })
})
