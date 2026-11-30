// GEDZIP media round-trip + OBJE gate unit test (STG v467-B1).
//
// Focus: package GEDCOM 7 text containing OBJE records via packageGedzip,
// reopened via importGedzip, then run scanObjeGate over
// the result. The round-trip text must be identical to the original text,
// a valid document passes the gate without errors, and two cardinality
// violations (FILE without FORM, OBJE without FILE) stay intact after
// the round trip and are rejected by the gate with stable codes.
//
// Anchor alignment note: exportGedzip requires a full application input
// (ExportGedcom70Input), so the ZIP layer is tested directly through
// packageGedzip, the same function exportGedzip also calls
// internally. The meaning of each case stays: package GEDZIP, open, then gate.

import { describe, expect, it } from 'vitest'
import { importGedzip } from './importGedzip'
import { packageGedzip } from './exportGedzip'
import { scanObjeGate } from './objeGate'

const MEDIA_GEDCOM = [
  '0 HEAD',
  '1 GEDC',
  '2 VERS 7.0',
  '1 CHAR',
  '2 FORM UTF-8',
  '0 @I1@ INDI',
  '1 OBJE @O1@',
  '0 @O1@ OBJE',
  '1 FILE https://example.com/photo.jpg',
  '2 FORM image/jpeg',
  '0 TRLR',
].join('\n')

function buildArchive(text: string, mtime?: Date) {
  const packaged = packageGedzip(text, mtime ? { mtime } : undefined)
  if (!packaged.ok) throw new Error('fixture uji ditolak guard limit packageGedzip')
  return packaged.zip
}

describe('gedzip media round-trip + OBJE gate', () => {
  it('case 1: packaging then opening round-trips to byte-identical text', () => {
    const zip = buildArchive(MEDIA_GEDCOM)
    expect(importGedzip(zip)).toBe(MEDIA_GEDCOM)
  })

  it('case 2: the round-trip text passes scanObjeGate without errors', () => {
    const zip = buildArchive(MEDIA_GEDCOM)
    const text = importGedzip(zip)
    expect(scanObjeGate(text)).toEqual([])
  })

  it('case 3: FILE without FORM stays intact and is rejected by the gate with FILE_NO_FORM', () => {
    const broken = MEDIA_GEDCOM
      .split('\n')
      .filter((line) => line !== '2 FORM image/jpeg')
      .join('\n')
    const zip = buildArchive(broken)
    const text = importGedzip(zip)
    expect(text).toBe(broken)
    const errors = scanObjeGate(text)
    expect(errors.length).toBeGreaterThan(0)
    const [first] = errors
    expect(first?.code).toBe('FILE_NO_FORM')
  })

  it('case 4: OBJE without FILE stays intact and is rejected by the gate with OBJE_NO_FILE', () => {
    const broken = MEDIA_GEDCOM
      .split('\n')
      .filter(
        (line) =>
          line !== '1 FILE https://example.com/photo.jpg' &&
          line !== '2 FORM image/jpeg',
      )
      .join('\n')
    const zip = buildArchive(broken)
    const text = importGedzip(zip)
    expect(text).toBe(broken)
    const errors = scanObjeGate(text)
    expect(errors.some((e) => e.code === 'OBJE_NO_FILE')).toBe(true)
  })

  it('case 5: a round trip with an explicit mtime still yields identical text', () => {
    const zip = buildArchive(MEDIA_GEDCOM, new Date('2026-11-27T00:00:00Z'))
    expect(importGedzip(zip)).toBe(MEDIA_GEDCOM)
  })

  it('case 6: a non-ZIP input fails explicitly as an Error', () => {
    expect(() => importGedzip(new TextEncoder().encode('not an archive'))).toThrow(Error)
  })
})
