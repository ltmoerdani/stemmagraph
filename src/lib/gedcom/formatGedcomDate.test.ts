// GEDCOM 7 date formatter unit test (S1F4-A).
//
// Focus: formatGedcomDateValue maps every dateKind from a
// parseEventDate result to a GEDCOM 7 DateValue payload with precision
// preserved exactly (year only stays year only, month+year without
// a day, ranges keep the precision of each side), and returns null for
// parser results that do not represent a valid date (raw fallback at the
// export). Cases are built through parseEventDate so the real contract
// parser -> formatter path under test, not hand-built objects.

import { describe, expect, it } from 'vitest'
import { parseEventDate } from './parseEventDate'
import { formatGedcomDateValue } from './formatGedcomDate'

describe('formatGedcomDateValue: EXACT menjaga presisi', () => {
  it('a GEDCOM day+month+year is written as-is', () => {
    expect(formatGedcomDateValue(parseEventDate('12 MAR 1945'))).toBe('12 MAR 1945')
  })

  it('a full ISO 8601 day maps to a GEDCOM month', () => {
    expect(formatGedcomDateValue(parseEventDate('1945-03-12'))).toBe('12 MAR 1945')
  })

  it('month+year without a day stays dayless (never invent a day)', () => {
    expect(formatGedcomDateValue(parseEventDate('MAR 1945'))).toBe('MAR 1945')
  })

  it('an ISO 8601 month+year maps to a GEDCOM month without a day', () => {
    expect(formatGedcomDateValue(parseEventDate('1945-03'))).toBe('MAR 1945')
  })

  it('year only stays year only', () => {
    expect(formatGedcomDateValue(parseEventDate('1945'))).toBe('1945')
  })
})

describe('formatGedcomDateValue: loose-precision keywords', () => {
  it('ABT year only yields "ABT 1945"', () => {
    expect(formatGedcomDateValue(parseEventDate('ABT 1945'))).toBe('ABT 1945')
  })

  it('ABOUT (long form) with a full day is normalized to the ABT prefix', () => {
    expect(formatGedcomDateValue(parseEventDate('ABOUT 12 MAR 1945'))).toBe('ABT 12 MAR 1945')
  })

  it('ABT month+year keeps month precision without a day', () => {
    expect(formatGedcomDateValue(parseEventDate('ABT 1945-03'))).toBe('ABT MAR 1945')
  })

  it('BEF month+year yields the BEF prefix', () => {
    expect(formatGedcomDateValue(parseEventDate('BEFORE MAR 1900'))).toBe('BEF MAR 1900')
  })

  it('a full-day AFT yields the AFT prefix', () => {
    expect(formatGedcomDateValue(parseEventDate('AFT 12 JAN 1900'))).toBe('AFT 12 JAN 1900')
  })
})

describe('formatGedcomDateValue: RANGE', () => {
  it('BET..AND has equal precision on both sides', () => {
    expect(formatGedcomDateValue(parseEventDate('BET 1900 AND 1910'))).toBe('BET 1900 AND 1910')
  })

  it('BET..AND with mixed precision: each side is preserved separately', () => {
    expect(
      formatGedcomDateValue(parseEventDate('BET 12 MAR 1945 AND JUN 1950')),
    ).toBe('BET 12 MAR 1945 AND JUN 1950')
  })

  it('BET..AND with an ISO side fails the parser and returns null', () => {
    // The RANGE parser only accepts GEDCOM dates; an ISO side makes the
    // result fall back to ABOUT without components, and the formatter rejects it.
    expect(formatGedcomDateValue(parseEventDate('BET 1945-03-12 AND 1950'))).toBeNull()
  })
})

describe('formatGedcomDateValue: invalid -> null', () => {
  it('unparseable text (ABOUT without components) returns null', () => {
    expect(formatGedcomDateValue(parseEventDate('kira-kira 1945'))).toBeNull()
  })

  it('an empty string returns null', () => {
    expect(formatGedcomDateValue(parseEventDate(''))).toBeNull()
  })

  it('a null input at runtime returns null, without throwing', () => {
    expect(formatGedcomDateValue(null as unknown as Parameters<typeof formatGedcomDateValue>[0])).toBeNull()
  })

  it('lowercase letters are normalized by the parser into an uppercase month', () => {
    expect(formatGedcomDateValue(parseEventDate('abt 3 jun 2001'))).toBe('ABT 3 JUN 2001')
  })
})
