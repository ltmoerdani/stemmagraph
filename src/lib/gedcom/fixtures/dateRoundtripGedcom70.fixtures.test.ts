// DATE round-trip test for GEDCOM 7 (v459 unit 4, closing the remaining scope).
//
// Lossless definition of two classes over 15 fixture cases
// (dateRoundtripGedcom70.fixtures.ts):
//
// VERBATIM CLASSES (14 cases): parseEventDateExt results are re-formatted
// through formatGedcomDateValueExt and MUST BE byte-for-byte IDENTICAL to the
// original DATE string. Applies to EXACT (the formatter writes components
// without zero-padding, precision preserved), PERIOD (FROM/TO
// rebuilt from the same nested components), and CALENDAR (prefix
// escape prefix, body, and epoch are written verbatim).
//
// CANONICAL CLASS (1 case, epoch-bce-polos): the parser has no
 // structured representation for a BCE epoch without a calendar prefix
// (ParsedEventDate components do not carry the epoch), so the parse result
// falls back to ABOUT without components and the formatter returns null per
// contract (the raw fallback is then the caller's job at the export layer).
// For this case the assertion is that originalDateString is identical
// byte-for-byte with the source plus a null formatter; the string stays intact
// with no normalization at all, only its storage path differs.

import { describe, expect, it } from 'vitest'
import { parseEventDateExt } from '../parseEventDateExt'
import { formatGedcomDateValueExt } from '../formatGedcomDate'
import {
  DATE_FIXTURES_MAXIMAL70,
  DATE_FIXTURES_TURUNAN_GRAMMAR,
  DATE_ROUNDTRIP_FIXTURES,
  JUMLAH_KASUS_DATE_ROUNDTRIP,
  type DateRoundtripFixture,
} from './dateRoundtripGedcom70.fixtures'

/** Canonical case class: null formatter, verbatim through originalDateString. */
const KASUS_CANONICAL: ReadonlySet<string> = new Set(['epoch-bce-polos'])

describe('DATE round-trip fixtures: completeness of the 15 cases', () => {
  it('15 cases in total per the unit 4 plan', () => {
    expect(JUMLAH_KASUS_DATE_ROUNDTRIP).toBe(15)
    expect(DATE_ROUNDTRIP_FIXTURES.length).toBe(15)
  })

  it('split of 11 from maximal70 and 4 grammar derivatives', () => {
    expect(DATE_FIXTURES_MAXIMAL70.length).toBe(11)
    expect(DATE_FIXTURES_TURUNAN_GRAMMAR.length).toBe(4)
    expect(DATE_FIXTURES_MAXIMAL70.every((f) => f.asal === 'maximal70')).toBe(true)
    expect(DATE_FIXTURES_TURUNAN_GRAMMAR.every((f) => f.asal === 'turunan-grammar')).toBe(true)
  })

  it('all ids unique and dateVerbatim non-empty', () => {
    const ids = DATE_ROUNDTRIP_FIXTURES.map((f) => f.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(DATE_ROUNDTRIP_FIXTURES.every((f) => f.dateVerbatim.length > 0)).toBe(true)
  })

  it('official calendar dates and derivatives are fully covered', () => {
    const ids = new Set(DATE_ROUNDTRIP_FIXTURES.map((f) => f.id))
    expect(ids.has('kalender-julian')).toBe(true)
    expect(ids.has('kalender-hebrew')).toBe(true)
    expect(ids.has('kalender-french-r')).toBe(true)
    expect(ids.has('epoch-bce-polos')).toBe(true)
    expect(ids.has('periode-from-to-phrase-event')).toBe(true)
    expect(ids.has('periode-from-to-phrase-sour-data')).toBe(true)
    expect(ids.has('date-time-phrase')).toBe(true)
    expect(ids.has('tahun-saja-marr')).toBe(true)
  })
})

describe('DATE round trip per case', () => {
  for (const fx of DATE_ROUNDTRIP_FIXTURES) {
    it(`${fx.id}: ${fx.kelas}`, () => {
      const parsed = parseEventDateExt(fx.dateVerbatim)
      const formatted = formatGedcomDateValueExt(parsed)

      if (KASUS_CANONICAL.has(fx.id)) {
        // Canonical class: the parser does not represent a BCE epoch without a
        // calendar prefix, the formatter returns null per contract, and the original
        // string stays intact in originalDateString with no normalization.
        expect(formatted).toBeNull()
        expect(parsed.originalDateString).toBe(fx.dateVerbatim)
        expect(parsed.dateKind).toBe('ABOUT')
      } else {
        // Verbatim class: byte-for-byte identical to the original string.
        expect(formatted).toBe(fx.dateVerbatim)
        expect(parsed.originalDateString).toBe(fx.dateVerbatim)
      }
    })
  }
})

describe('dateKind matches the source shape', () => {
  const byId = new Map<string, DateRoundtripFixture>(
    DATE_ROUNDTRIP_FIXTURES.map((f) => [f.id, f]),
  )

  it('FROM/TO period yields PERIOD', () => {
    const periode = ['periode-from-to-phrase-event', 'periode-from-to-phrase-sour-data']
    for (const id of periode) {
      const fx = byId.get(id)
      expect(fx).toBeDefined()
      expect(parseEventDateExt((fx as DateRoundtripFixture).dateVerbatim).dateKind).toBe('PERIOD')
    }
  })

  it('TO only yields a PERIOD with an empty from', () => {
    const fx = byId.get('periode-to-saja-phrase')
    expect(fx).toBeDefined()
    const r = parseEventDateExt((fx as DateRoundtripFixture).dateVerbatim)
    expect(r.dateKind).toBe('PERIOD')
    if (r.dateKind === 'PERIOD') expect(r.from).toBeNull()
  })

  it('the three official calendars yield CALENDAR without issues', () => {
    const kalender = ['kalender-julian', 'kalender-hebrew', 'kalender-french-r']
    for (const id of kalender) {
      const fx = byId.get(id)
      expect(fx).toBeDefined()
      const r = parseEventDateExt((fx as DateRoundtripFixture).dateVerbatim)
      expect(r.dateKind).toBe('CALENDAR')
      if (r.dateKind === 'CALENDAR') expect(r.issues).toBeUndefined()
    }
  })

  it('exact dates and year-only yield EXACT', () => {
    const eksak = [
      'head-date-time', 'date-time-phrase', 'eksak-hari-bulan-tahun-polos',
      'eksak-buri-type', 'eksak-hari-satu-digit-jan', 'eksak-hari-satu-digit-chr',
      'eksak-27-mar-berulang', 'tahun-saja-marr',
    ]
    for (const id of eksak) {
      const fx = byId.get(id)
      expect(fx).toBeDefined()
      expect(parseEventDateExt((fx as DateRoundtripFixture).dateVerbatim).dateKind).toBe('EXACT')
    }
  })
})
