// GEDZIP import lib unit test (S1F5-C).
//
// Focus: importGedzip behaviour on synthetic archives: a real round trip
// against fflate zipSync (exportGedzip pattern), case-sensitive lookup of
// the gedcom.ged entry (the name GEDCOM.GED is rejected), and
// nested paths as application tolerance, determinism when
// candidate order when more than one exact candidate exists, plus explicit failures (an archive
// without .ged, a non-zip input). Non-UTF8 cases lock the behaviour
// TextDecoder default: invalid bytes are replaced with U+FFFD.

import { describe, expect, it } from 'vitest'
import { zipSync } from 'fflate'
import { importGedzip } from './importGedzip'

const SAMPLE_GEDCOM = [
  '0 HEAD',
  '1 GEDC',
  '2 VERS 7.0',
  '1 CHAR',
  '2 FORM UTF-8',
  '0 @I1@ INDI',
  '1 NAME Nama Contoh',
  '0 TRLR',
].join('\n')

function encodeGedcom(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

describe('importGedzip', () => {
  it('round trip: returns identical GEDCOM text from a zipSync archive', () => {
    const zip = zipSync({ 'gedcom.ged': encodeGedcom(SAMPLE_GEDCOM) })
    expect(importGedzip(zip)).toBe(SAMPLE_GEDCOM)
  })

  it('round trip with exportGedzip: packageGedzip then importGedzip reverses it', async () => {
    const { packageGedzip } = await import('./exportGedzip')
    const packaged = packageGedzip(SAMPLE_GEDCOM, {
      mtime: new Date('2026-09-14T00:00:00Z'),
    })
    assert(packaged.ok)
    expect(importGedzip(packaged.zip)).toBe(SAMPLE_GEDCOM)
  })

  it('an entry name with different case (GEDCOM.GED) is rejected: case-sensitive matching', () => {
    const zip = zipSync({ 'GEDCOM.GED': encodeGedcom(SAMPLE_GEDCOM) })
    expect(() => importGedzip(zip)).toThrowError(/gedcom\.ged/)
  })

  it('an entry on a nested path is still found', () => {
    const zip = zipSync({
      'docs/family/gedcom.ged': encodeGedcom(SAMPLE_GEDCOM),
    })
    expect(importGedzip(zip)).toBe(SAMPLE_GEDCOM)
  })

  it('two exact candidates are picked deterministically by name order', () => {
    const zip = zipSync({
      'gedcom.ged': encodeGedcom('0 HEAD\n0 TRLR\n'),
      'backup/gedcom.ged': encodeGedcom(SAMPLE_GEDCOM),
    })
    // Raw code point order: 'backup/gedcom.ged' before 'gedcom.ged'.
    expect(importGedzip(zip)).toBe(SAMPLE_GEDCOM)
  })

  it('an archive without a .ged entry throws an Error with a clear message', () => {
    const zip = zipSync({ 'readme.txt': encodeGedcom('not gedcom') })
    expect(() => importGedzip(zip)).toThrowError(/gedcom\.ged/)
  })

  it('non-zip data throws an Error', () => {
    const notZip = encodeGedcom('this is just plain text, not an archive')
    expect(() => importGedzip(notZip)).toThrowError(/not a readable GEDZIP archive/)
  })

  it('non-UTF8 bytes are decoded with U+FFFD replacement per the TextDecoder default', () => {
    const bytes = new Uint8Array([
      0x30, 0x20, 0x40, 0x49, 0x31, 0x40, 0x20, 0x49, 0x4e, 0x44, 0x49, 0x0a,
      0xff, 0xfe,
    ])
    const zip = zipSync({ 'gedcom.ged': bytes })
    const text = importGedzip(zip)
    expect(text.startsWith('0 @I1@ INDI\n')).toBe(true)
    expect(text).toContain('\uFFFD')
  })
})

function assert(condition: boolean): asserts condition {
  if (!condition) throw new Error('expected packaged.ok')
}
