// Composite GEDCOM date parser unit test (S1 phase 3 preparation, parser item).
//
// Focus: every dateKind (EXACT/ABOUT/BEFORE/AFTER/RANGE), fail-safe fallback
// (a failed parse does not throw and does not invent precision), plus edge cases:
// empty string, whitespace, random text, partial dates, BET without AND,
// impossible dates, calendar escapes, and the originalDateString intact guarantee.

import { describe, expect, it } from 'vitest'
import { parseEventDate } from './parseEventDate'

describe('parseEventDate - EXACT', () => {
  it('parses a full day month year date', () => {
    const r = parseEventDate('12 JAN 1900')
    expect(r).toMatchObject({ dateKind: 'EXACT', day: 12, month: 1, year: 1900 })
  })

  it('parses year only', () => {
    const r = parseEventDate('1900')
    expect(r).toMatchObject({ dateKind: 'EXACT', year: 1900 })
    expect(r).not.toHaveProperty('day')
    expect(r).not.toHaveProperty('month')
  })

  it('parses month and year without a day', () => {
    const r = parseEventDate('JAN 1900')
    expect(r).toMatchObject({ dateKind: 'EXACT', month: 1, year: 1900 })
    expect(r).not.toHaveProperty('day')
  })

  it('case-insensitive months', () => {
    expect(parseEventDate('12 jan 1900')).toMatchObject({ dateKind: 'EXACT', day: 12, month: 1 })
    expect(parseEventDate('mar 1902')).toMatchObject({ dateKind: 'EXACT', month: 3, year: 1902 })
  })

  it('collapses excess whitespace', () => {
    const r = parseEventDate('  12   JAN   1900  ')
    expect(r).toMatchObject({ dateKind: 'EXACT', day: 12, month: 1, year: 1900 })
  })

  it('29 FEB is only valid in a leap year', () => {
    expect(parseEventDate('29 FEB 2000')).toMatchObject({ dateKind: 'EXACT', year: 2000 })
    expect(parseEventDate('29 FEB 1900')).toMatchObject({ dateKind: 'ABOUT' })
  })
})

describe('parseEventDate - ABOUT / BEFORE / AFTER', () => {
  it('ABT maps to ABOUT with the year component', () => {
    expect(parseEventDate('ABT 1900')).toMatchObject({ dateKind: 'ABOUT', year: 1900 })
  })

  it('ABOUT with a full date', () => {
    expect(parseEventDate('ABOUT 12 JAN 1900')).toMatchObject({
      dateKind: 'ABOUT', day: 12, month: 1, year: 1900,
    })
  })

  it('BEF and BEFORE map to BEFORE', () => {
    expect(parseEventDate('BEF MAR 1902')).toMatchObject({ dateKind: 'BEFORE', month: 3, year: 1902 })
    expect(parseEventDate('BEFORE 1 JAN 1990')).toMatchObject({
      dateKind: 'BEFORE', day: 1, month: 1, year: 1990,
    })
  })

  it('AFT and AFTER map to AFTER', () => {
    expect(parseEventDate('AFT 1900')).toMatchObject({ dateKind: 'AFTER', year: 1900 })
    expect(parseEventDate('after 5 DEC 1850')).toMatchObject({
      dateKind: 'AFTER', day: 5, month: 12, year: 1850,
    })
  })

  it('ABT with a broken date side falls back to ABOUT without components', () => {
    const r = parseEventDate('ABT garbage')
    expect(r).toMatchObject({ dateKind: 'ABOUT', originalDateString: 'ABT garbage' })
    expect(r).not.toHaveProperty('year')
    expect(r).not.toHaveProperty('month')
    expect(r).not.toHaveProperty('day')
  })
})

describe('parseEventDate - RANGE', () => {
  it('BET AND with year only', () => {
    const r = parseEventDate('BET 1900 AND 1910')
    expect(r).toMatchObject({
      dateKind: 'RANGE',
      from: { year: 1900 },
      to: { year: 1910 },
    })
  })

  it('BET AND with mixed precision per side', () => {
    const r = parseEventDate('BET 12 JAN 1900 AND MAR 1902')
    expect(r).toMatchObject({
      dateKind: 'RANGE',
      from: { day: 12, month: 1, year: 1900 },
      to: { month: 3, year: 1902 },
    })
  })
})

describe('parseEventDate - fallback fail-safe', () => {
  it('an empty string yields ABOUT without components', () => {
    const r = parseEventDate('')
    expect(r).toMatchObject({ dateKind: 'ABOUT', originalDateString: '' })
    expect(r).not.toHaveProperty('year')
  })

  it('whitespace only yields ABOUT', () => {
    expect(parseEventDate('   ')).toMatchObject({ dateKind: 'ABOUT' })
  })

  it('random text without a date yields ABOUT', () => {
    const r = parseEventDate('teks acak bukan tanggal')
    expect(r).toMatchObject({ dateKind: 'ABOUT', originalDateString: 'teks acak bukan tanggal' })
    expect(r).not.toHaveProperty('year')
  })

  it('BET without AND falls back to ABOUT, originalDateString intact', () => {
    const r = parseEventDate('BET 1900')
    expect(r).toMatchObject({ dateKind: 'ABOUT', originalDateString: 'BET 1900' })
    expect(r).not.toHaveProperty('year')
  })

  it('BET AND with an empty target side falls back to ABOUT', () => {
    const r = parseEventDate('BET 1900 AND')
    expect(r).toMatchObject({ dateKind: 'ABOUT', originalDateString: 'BET 1900 AND' })
  })

  it('the impossible date 31 FEB falls back to ABOUT without inventing precision', () => {
    const r = parseEventDate('31 FEB 1900')
    expect(r).toMatchObject({ dateKind: 'ABOUT', originalDateString: '31 FEB 1900' })
    expect(r).not.toHaveProperty('day')
    expect(r).not.toHaveProperty('year')
  })

  it('a keyword without a date yields ABOUT', () => {
    expect(parseEventDate('ABT')).toMatchObject({ dateKind: 'ABOUT' })
    expect(parseEventDate('BEFORE')).toMatchObject({ dateKind: 'ABOUT' })
  })

  it('day 0 and 32 are rejected', () => {
    expect(parseEventDate('0 JAN 1900')).toMatchObject({ dateKind: 'ABOUT' })
    expect(parseEventDate('32 JAN 1900')).toMatchObject({ dateKind: 'ABOUT' })
  })

  it('sintaks FROM TO di luar lingkup jatuh ke ABOUT', () => {
    expect(parseEventDate('FROM 1900 TO 1910')).toMatchObject({
      dateKind: 'ABOUT',
      originalDateString: 'FROM 1900 TO 1910',
    })
  })
})

describe('parseEventDate - general contract', () => {
  it('originalDateString returns the verbatim input including calendar escapes', () => {
    const raw = '  @#DGREGORIAN@ 12 JAN 1900 '
    const r = parseEventDate(raw)
    expect(r.originalDateString).toBe(raw)
    expect(r).toMatchObject({ dateKind: 'EXACT', day: 12, month: 1, year: 1900 })
  })

  it('does not invent precision: the ABOUT fallback result has no date components', () => {
    for (const bad of ['', '   ', 'xxx', 'BET 1 JAN AND 2 JAN 1900']) {
      const r = parseEventDate(bad)
      expect(r.dateKind).toBe('ABOUT')
      expect(r).not.toHaveProperty('day')
      expect(r).not.toHaveProperty('month')
      expect(r).not.toHaveProperty('year')
      expect(r).not.toHaveProperty('from')
      expect(r).not.toHaveProperty('to')
    }
  })
})

describe('parseEventDate - ISO 8601 (S1F3-A)', () => {
  it('a complete ISO YYYY-MM-DD parses to a full EXACT', () => {
    const r = parseEventDate('1945-03-15')
    expect(r).toMatchObject({ dateKind: 'EXACT', day: 15, month: 3, year: 1945 })
    expect(r.originalDateString).toBe('1945-03-15')
  })

  it('parses an ISO year-month without inventing a day', () => {
    const r = parseEventDate('1945-03')
    expect(r).toMatchObject({ dateKind: 'EXACT', month: 3, year: 1945 })
    expect(r).not.toHaveProperty('day')
  })

  it('an ISO year-only stays EXACT year via the existing GEDCOM YEAR rule', () => {
    const r = parseEventDate('1945')
    expect(r).toMatchObject({ dateKind: 'EXACT', year: 1945 })
    expect(r).not.toHaveProperty('month')
    expect(r).not.toHaveProperty('day')
  })

  it('ABT and ABOUT with an ISO date map to ABOUT with components', () => {
    expect(parseEventDate('ABT 1945-03-15')).toMatchObject({
      dateKind: 'ABOUT', day: 15, month: 3, year: 1945,
    })
    expect(parseEventDate('ABOUT 1945-03')).toMatchObject({
      dateKind: 'ABOUT', month: 3, year: 1945,
    })
  })

  it('BEF and BEFORE with an ISO date map to BEFORE', () => {
    expect(parseEventDate('BEF 1945-03-15')).toMatchObject({
      dateKind: 'BEFORE', day: 15, month: 3, year: 1945,
    })
    expect(parseEventDate('BEFORE 1945-03')).toMatchObject({
      dateKind: 'BEFORE', month: 3, year: 1945,
    })
  })

  it('AFT and AFTER with an ISO date map to AFTER', () => {
    expect(parseEventDate('AFT 1945-03-15')).toMatchObject({
      dateKind: 'AFTER', day: 15, month: 3, year: 1945,
    })
    expect(parseEventDate('AFTER 1945-03')).toMatchObject({
      dateKind: 'AFTER', month: 3, year: 1945,
    })
  })

  it('leap 29 FEB: 2024-02-29 is valid EXACT, 2023-02-29 fails to ABOUT', () => {
    expect(parseEventDate('2024-02-29')).toMatchObject({
      dateKind: 'EXACT', day: 29, month: 2, year: 2024,
    })
    const r = parseEventDate('2023-02-29')
    expect(r).toMatchObject({ dateKind: 'ABOUT', originalDateString: '2023-02-29' })
    expect(r).not.toHaveProperty('day')
    expect(r).not.toHaveProperty('month')
    expect(r).not.toHaveProperty('year')
  })

  it('month 13 and day 32 are rejected, falling back to ABOUT without components', () => {
    for (const bad of ['1945-13-01', '1945-00-10', '1945-05-32', '1945-05-00']) {
      const r = parseEventDate(bad)
      expect(r).toMatchObject({ dateKind: 'ABOUT', originalDateString: bad })
      expect(r).not.toHaveProperty('year')
      expect(r).not.toHaveProperty('month')
      expect(r).not.toHaveProperty('day')
    }
  })

  it('an ISO with a time part fails to parse, original intact with no invented precision', () => {
    for (const raw of ['1945-03-15T10:00:00', 'ABT 1945-03-15T10:00:00']) {
      const r = parseEventDate(raw)
      expect(r).toMatchObject({ dateKind: 'ABOUT', originalDateString: raw })
      expect(r).not.toHaveProperty('year')
      expect(r).not.toHaveProperty('month')
      expect(r).not.toHaveProperty('day')
    }
  })

  it('whitespace around an ISO date is folded', () => {
    expect(parseEventDate('  1945-03-15  ')).toMatchObject({
      dateKind: 'EXACT', day: 15, month: 3, year: 1945,
    })
    expect(parseEventDate('\t aft \t 1945-03 \n')).toMatchObject({
      dateKind: 'AFTER', month: 3, year: 1945,
    })
  })

  it('ISO prefix keywords are case-insensitive', () => {
    expect(parseEventDate('abt 1945-03-15')).toMatchObject({
      dateKind: 'ABOUT', day: 15, month: 3, year: 1945,
    })
    expect(parseEventDate('before 1945-03')).toMatchObject({
      dateKind: 'BEFORE', month: 3, year: 1945,
    })
    expect(parseEventDate('After 1945-03-15')).toMatchObject({
      dateKind: 'AFTER', day: 15, month: 3, year: 1945,
    })
  })

  it('ISO forms outside the contract fail to parse: single digit, ordinal, week, year 0', () => {
    for (const bad of ['1945-3-15', '1945-3', '1945-074', '1945-W11-3', '0000-03-15', '19450315']) {
      const r = parseEventDate(bad)
      expect(r).toMatchObject({ dateKind: 'ABOUT', originalDateString: bad })
      expect(r).not.toHaveProperty('year')
    }
  })

  it('RANGE BET AND still only accepts GEDCOM dates in this phase', () => {
    const r = parseEventDate('BET 1945-03-15 AND 1950-06-30')
    expect(r).toMatchObject({
      dateKind: 'ABOUT',
      originalDateString: 'BET 1945-03-15 AND 1950-06-30',
    })
    expect(r).not.toHaveProperty('from')
    expect(r).not.toHaveProperty('to')
  })

  it('the old GEDCOM format still runs alongside ISO', () => {
    expect(parseEventDate('12 JAN 1900')).toMatchObject({
      dateKind: 'EXACT', day: 12, month: 1, year: 1900,
    })
    expect(parseEventDate('ABT 12 JAN 1900')).toMatchObject({
      dateKind: 'ABOUT', day: 12, month: 1, year: 1900,
    })
    expect(parseEventDate('BET 1900 AND 1910')).toMatchObject({
      dateKind: 'RANGE', from: { year: 1900 }, to: { year: 1910 },
    })
    expect(parseEventDate('31 FEB 1900')).toMatchObject({ dateKind: 'ABOUT' })
  })
})
