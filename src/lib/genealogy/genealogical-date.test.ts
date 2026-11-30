import { describe, it, expect } from 'vitest'
import {
  parseGenealogicalDate,
  toGedcomDateValue,
  formatHuman,
  roundTrip,
  normalizeQuality,
} from './genealogical-date'

describe('parseGenealogicalDate: exact date', () => {
  it('a single year becomes modifier exact', () => {
    expect(parseGenealogicalDate('1900')).toEqual({ modifier: 'exact', year: 1900, quality: null })
  })

  it('empty or null input yields null', () => {
    expect(parseGenealogicalDate(null)).toBeNull()
    expect(parseGenealogicalDate(undefined)).toBeNull()
    expect(parseGenealogicalDate('   ')).toBeNull()
  })
})

describe('FROM-TO (period) vs BET-AND (range): two different semantics', () => {
  it('FROM 1900 TO 1910 yields modifier from with two endpoints', () => {
    expect(parseGenealogicalDate('FROM 1900 TO 1910')).toEqual({
      modifier: 'from', year: 1900, year2: 1910, quality: null,
    })
  })

  it('BET 1900 AND 1910 yields modifier range with two endpoints', () => {
    expect(parseGenealogicalDate('BET 1900 AND 1910')).toEqual({
      modifier: 'range', year: 1900, year2: 1910, quality: null,
    })
  })

  it('the two semantics are not swapped even with the same endpoints', () => {
    const period = parseGenealogicalDate('FROM 1900 TO 1910')
    const search = parseGenealogicalDate('BET 1900 AND 1910')
    expect(period?.modifier).toBe('from')
    expect(search?.modifier).toBe('range')
    expect(toGedcomDateValue(period!)).toBe('FROM 1900 TO 1910')
    expect(toGedcomDateValue(search!)).toBe('BET 1900 AND 1910')
  })

  it('AFTER and BEFORE map to the single from/to endpoints', () => {
    expect(parseGenealogicalDate('AFTER 1900')).toEqual({ modifier: 'from', year: 1900, quality: null })
    expect(parseGenealogicalDate('BEFORE 1950')).toEqual({ modifier: 'to', year: 1950, quality: null })
  })
})

describe('modifier ABT/CAL/EST: exact word count', () => {
  it('ABT 1900 becomes about', () => {
    expect(parseGenealogicalDate('ABT 1900')).toEqual({ modifier: 'about', year: 1900, quality: null })
  })

  it('CAL 1875 becomes calculated', () => {
    expect(parseGenealogicalDate('CAL 1875')).toEqual({ modifier: 'calculated', year: 1875, quality: null })
  })

  it('EST 1850 becomes estimated', () => {
    expect(parseGenealogicalDate('EST 1850')).toEqual({ modifier: 'estimated', year: 1850, quality: null })
  })

  it('an approx word with two or four words falls to phrase, not modifier', () => {
    expect(parseGenealogicalDate('ABT ABCD')?.phrase).toBe('ABT ABCD')
    expect(parseGenealogicalDate('ABT 1900 1910')?.phrase).toBe('ABT 1900 1910')
    expect(parseGenealogicalDate('ABT 1900 1910')?.modifier).toBe('exact')
  })
})

describe('quality as an axis separate from modifier', () => {
  it('parse result defaults quality to null without source metadata', () => {
    expect(parseGenealogicalDate('1900')?.quality).toBeNull()
  })

  it('normalizeQuality maps the three quality values', () => {
    expect(normalizeQuality('PRIMARY')).toBe('primary')
    expect(normalizeQuality('secondary')).toBe('secondary')
    expect(normalizeQuality('Tertiary')).toBe('tertiary')
  })

  it('normalizeQuality returns null for unstated or unknown input', () => {
    expect(normalizeQuality(undefined)).toBeNull()
    expect(normalizeQuality('bogus')).toBeNull()
  })

  it('quality can be attached to a date with any modifier without changing the modifier', () => {
    const dated = { ...parseGenealogicalDate('ABT 1900')!, quality: 'secondary' as const }
    expect(dated.modifier).toBe('about')
    expect(dated.quality).toBe('secondary')
    expect(formatHuman(dated)).toBe('sekitar 1900 [secondary]')
  })
})

describe('the original phrase is stored whole', () => {
  it('free text becomes exact with the phrase uncropped', () => {
    expect(parseGenealogicalDate('musim panen 1870-an')).toEqual({
      modifier: 'exact', phrase: 'musim panen 1870-an', quality: null,
    })
  })

  it('phrase serialization is wrapped in parentheses so it stays one value', () => {
    const parsed = parseGenealogicalDate('musim panen 1870-an')
    expect(toGedcomDateValue(parsed!)).toBe('(musim panen 1870-an)')
  })
})

describe('roundTrip identity for all structured date classes', () => {
  const inputs = ['1900', 'FROM 1900 TO 1910', 'BET 1900 AND 1910', 'ABT 1900', 'CAL 1875', 'EST 1850']

  it.each(inputs)('roundTrip(%s) equals a direct parse', (input) => {
    expect(roundTrip(input)).toEqual(parseGenealogicalDate(input))
  })
})

describe('toGedcomDateValue: valid GEDCOM 7 output', () => {
  it('produces a recognized GEDCOM 7 DATE value', () => {
    expect(toGedcomDateValue(parseGenealogicalDate('1900')!)).toBe('1900')
    expect(toGedcomDateValue(parseGenealogicalDate('FROM 1900 TO 1910')!)).toBe('FROM 1900 TO 1910')
    expect(toGedcomDateValue(parseGenealogicalDate('BET 1900 AND 1910')!)).toBe('BET 1900 AND 1910')
    expect(toGedcomDateValue(parseGenealogicalDate('ABT 1900')!)).toBe('ABT 1900')
    expect(toGedcomDateValue(parseGenealogicalDate('BEFORE 1950')!)).toBe('TO 1950')
  })

  it('formatHuman summarizes the date for the UI', () => {
    expect(formatHuman(parseGenealogicalDate('1900')!)).toBe('1900')
    expect(formatHuman(parseGenealogicalDate('FROM 1900 TO 1910')!)).toBe('sejak 1900 hingga 1910')
  })

  it('formatHuman locale en produces English text', () => {
    expect(formatHuman(parseGenealogicalDate('BET 1900 AND 1910')!, 'en')).toBe('between 1900 and 1910')
    expect(formatHuman(parseGenealogicalDate('FROM 1900 TO 1910')!, 'en')).toBe('from 1900 to 1910')
    expect(formatHuman(parseGenealogicalDate('BEFORE 1950')!, 'en')).toBe('until 1950')
    expect(formatHuman(parseGenealogicalDate('ABT 1900')!, 'en')).toBe('about 1900')
    expect(formatHuman(parseGenealogicalDate('CAL 1875')!, 'en')).toBe('calculated 1875')
    expect(formatHuman(parseGenealogicalDate('EST 1850')!, 'en')).toBe('estimated 1850')
    expect(formatHuman({ ...parseGenealogicalDate('ABT 1900')!, quality: 'secondary' }, 'en')).toBe(
      'about 1900 [secondary]',
    )
    // Default locale must stay 'id' so existing callers are unaffected.
    expect(formatHuman(parseGenealogicalDate('ABT 1900')!)).toBe('sekitar 1900')
  })
})
