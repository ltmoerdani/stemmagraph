// Dedicated displayEventDate test file (v271 phase i).
//
// Purely deterministic: no system clock, no Date, no timers.
// Input is built through parseEventDate, following real usage
// (parser -> display), coverage:
//   - 4 kind (EXACT/ABOUT/BEFORE/AFTER) x 2 locale (id/en)
//   - year-only, month+year, and day+month+year precision preserved per kind
//   - an unknown locale falls back to 'en'
//   - RANGE returns null (out of scope for phase i)
//   - invalid components / unknown dateKind return null
//   - pure determinism: identical results across calls

import { describe, expect, it } from 'vitest'

import { parseEventDate } from './parseEventDate'
import { displayEventDate } from './eventDateDisplay'

describe('displayEventDate: EXACT without prefix, precision preserved', () => {
  it('id: day month year without prefix', () => {
    expect(displayEventDate(parseEventDate('12 MAR 1945'), 'id')).toBe('12 MAR 1945')
  })

  it('en: day month year without prefix', () => {
    expect(displayEventDate(parseEventDate('12 MAR 1945'), 'en')).toBe('12 MAR 1945')
  })

  it('id: month year without prefix', () => {
    expect(displayEventDate(parseEventDate('MAR 1945'), 'id')).toBe('MAR 1945')
  })

  it('en: year only without prefix', () => {
    expect(displayEventDate(parseEventDate('1945'), 'en')).toBe('1945')
  })
})

describe('displayEventDate: ABOUT prefix per locale', () => {
  it('id: about + year only', () => {
    expect(displayEventDate(parseEventDate('ABT 1900'), 'id')).toBe('sekitar 1900')
  })

  it('en: about + day month year', () => {
    expect(displayEventDate(parseEventDate('ABT 12 MAR 1945'), 'en')).toBe('about 12 MAR 1945')
  })

  it('id: about + month year from a long ABOUT input', () => {
    expect(displayEventDate(parseEventDate('ABOUT 1945-03'), 'id')).toBe('sekitar MAR 1945')
  })
})

describe('displayEventDate: BEFORE prefix per locale', () => {
  it('id: before + year only', () => {
    expect(displayEventDate(parseEventDate('BEF 1910'), 'id')).toBe('sebelum 1910')
  })

  it('en: before + day month year', () => {
    expect(displayEventDate(parseEventDate('BEFORE 12 MAR 1945'), 'en')).toBe('before 12 MAR 1945')
  })
})

describe('displayEventDate: AFTER prefix per locale', () => {
  it('id: after + year only', () => {
    expect(displayEventDate(parseEventDate('AFT 1888'), 'id')).toBe('sesudah 1888')
  })

  it('en: after + month year', () => {
    expect(displayEventDate(parseEventDate('AFT JUN 1901'), 'en')).toBe('after JUN 1901')
  })
})

describe('displayEventDate: unknown locale falls back to en', () => {
  it("unknown locale 'es' falls back to en", () => {
    expect(displayEventDate(parseEventDate('ABT 1900'), 'es' as 'id' | 'en')).toBe('about 1900')
  })

  it("an empty unknown locale string falls back to en", () => {
    expect(displayEventDate(parseEventDate('BEF 1910'), '' as 'id' | 'en')).toBe('before 1910')
  })
})

describe('displayEventDate: RANGE null per the string | null contract', () => {
  it('id: RANGE returns null', () => {
    expect(displayEventDate(parseEventDate('BET 1900 AND 1910'), 'id')).toBeNull()
  })

  it('en: RANGE returns null', () => {
    expect(displayEventDate(parseEventDate('BET 12 MAR 1945 AND 20 DEC 1950'), 'en')).toBeNull()
  })
})

describe('displayEventDate: null for invalid input, purely deterministic', () => {
  it('ABOUT without components (parser parse-failure result) returns null', () => {
    expect(displayEventDate(parseEventDate('BET x AND y'), 'id')).toBeNull()
  })

  it('unknown dateKind returns null', () => {
    const asing = { dateKind: 'MYSTERY', year: 1900 } as unknown as Parameters<
      typeof displayEventDate
    >[0]
    expect(displayEventDate(asing, 'en')).toBeNull()
  })

  it('null input returns null without throwing', () => {
    expect(displayEventDate(null as unknown as Parameters<typeof displayEventDate>[0], 'id')).toBeNull()
  })

  it('determinism: two identical calls, no system clock', () => {
    const parsed = parseEventDate('ABT 12 MAR 1945')
    expect(displayEventDate(parsed, 'id')).toBe(displayEventDate(parsed, 'id'))
    expect(displayEventDate(parsed, 'id')).toBe('sekitar 12 MAR 1945')
  })
})
