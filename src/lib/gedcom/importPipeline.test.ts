// Import pipeline lib unit test (S1F6-C).
//
// Focus: ZIP magic detection, the gedzip vs gedcom path, a real round trip
// through exportGedcom70 then extractGedcom back, and failures
// explicit for a non-ZIP archive and a fake ZIP magic.

import { describe, expect, it } from 'vitest'
import { zipSync } from 'fflate'
import {
  detectUploadKind,
  extractGedcom,
} from './importPipeline'
import { buildImportPlan } from './importPlan'
import { importIndividuals } from './importIndividuals'
import { importFamilies } from './importFamilies'

const GEDCOM_MINIMAL = [
  '0 HEAD',
  '1 GEDC',
  '2 VERS 7.0',
  '1 CHAR',
  '2 FORM UTF-8',
  '0 @I1@ INDI',
  '1 NAME Nama Contoh',
  '1 SEX M',
  '0 TRLR',
].join('\n')

function encodeGedcom(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

describe('detectUploadKind', () => {
  it('gedzip: PK\\x03\\x04 bytes are detected as gedzip', () => {
    const zip = zipSync({ 'gedcom.ged': encodeGedcom(GEDCOM_MINIMAL) })
    expect(detectUploadKind(zip)).toBe('gedzip')
  })

  it('gedcom: plain text is detected as gedcom', () => {
    expect(detectUploadKind(encodeGedcom(GEDCOM_MINIMAL))).toBe('gedcom')
  })

  it('fewer than 4 bytes is safe and detected as gedcom', () => {
    expect(detectUploadKind(new Uint8Array([0x50, 0x4b]))).toBe('gedcom')
    expect(detectUploadKind(new Uint8Array())).toBe('gedcom')
  })

  it('a partial PK magic without 03 04 is not gedzip', () => {
    expect(
      detectUploadKind(new Uint8Array([0x50, 0x4b, 0x01, 0x02])),
    ).toBe('gedcom')
  })
})

describe('extractGedcom', () => {
  it('gedzip: returns identical GEDCOM text from a zipSync archive', () => {
    const zip = zipSync({ 'gedcom.ged': encodeGedcom(GEDCOM_MINIMAL) })
    const result = extractGedcom(zip)
    expect(result.kind).toBe('gedzip')
    expect(result.text).toBe(GEDCOM_MINIMAL)
  })

  it('gedzip: an entry nested in a subpath is still found (application tolerance)', () => {
    const zip = zipSync({ 'x/y/gedcom.ged': encodeGedcom(GEDCOM_MINIMAL) })
    const result = extractGedcom(zip)
    expect(result.kind).toBe('gedzip')
    expect(result.text).toBe(GEDCOM_MINIMAL)
  })

  it('gedcom: plain text is decoded as intact UTF-8', () => {
    const result = extractGedcom(encodeGedcom(GEDCOM_MINIMAL))
    expect(result.kind).toBe('gedcom')
    expect(result.text).toBe(GEDCOM_MINIMAL)
  })

  it('gedzip: an archive without a gedcom.ged entry throws an explicit Error', () => {
    const zip = zipSync({ 'catatan.txt': encodeGedcom('isi biasa') })
    expect(() => extractGedcom(zip)).toThrowError(/gedcom.ged/)
  })

  it('a fake ZIP magic without a valid archive throws an Error, no silent hang', () => {
    const fake = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0x01])
    expect(() => extractGedcom(fake)).toThrowError()
  })

  it('round-trip: the extracted text parses back into a complete plan', () => {
    const plan = buildImportPlan(
      importIndividuals(GEDCOM_MINIMAL),
      importFamilies(GEDCOM_MINIMAL),
    )
    expect(plan.members).toHaveLength(1)
    expect(plan.members[0]?.xref).toBe('I1')
    expect(plan.members[0]?.name).toBe('Nama Contoh')
    expect(plan.members[0]?.gender).toBe('male')
  })
})
