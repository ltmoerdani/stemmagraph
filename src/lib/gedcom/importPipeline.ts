// GEDCOM detection and extraction from an uploaded file (S1F6-C).
//
// A small bridge between <input type="file"> and the lib import chain
// (importIndividuals + importFamilies + buildImportPlan +
// applyImportPlan). It has one job: tell uploaded GEDZIP bytes apart from
// plain GEDCOM via the ZIP magic, then return GEDCOM text ready to
// parse.
//
// Pure contract: no DB, no env, no state, no DOM.
// An invalid GEDZIP archive is thrown explicitly by importGedzip
// (Error with a clear message) so the UI caller can display it
// as-is; plain GEDCOM never throws.

import { importGedzip } from './importGedzip'

/** Detected kind of the uploaded source. */
export type GedcomUploadKind = 'gedzip' | 'gedcom'

/**
 * Classic ZIP local file header magic: 'P' 'K' 0x03 0x04. GEDZIP is a
 * ZIP, so these first four bytes are enough to tell them apart without
 * reading the file extension (users may freely rename a file, its contents no).
 */
function hasZipMagic(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  )
}

/** Tells the upload kind apart from the initial bytes; never throws. */
export function detectUploadKind(bytes: Uint8Array): GedcomUploadKind {
  return hasZipMagic(bytes) ? 'gedzip' : 'gedcom'
}

/** Extraction result: source kind plus GEDCOM text ready to parse. */
export interface ExtractedGedcom {
  kind: GedcomUploadKind
  text: string
}

/**
 * Turns upload bytes into GEDCOM text. The gedzip path is delegated
 * to importGedzip (unzipSync + case-insensitive gedcom.ged entry lookup,
 * throws an explicit Error for an invalid archive);
 * other paths are decoded as UTF-8 with the default TextDecoder (invalid
 * bytes become U+FFFD, consistent with the rest of the application).
 */
export function extractGedcom(bytes: Uint8Array): ExtractedGedcom {
  if (detectUploadKind(bytes) === 'gedzip') {
    return { kind: 'gedzip', text: importGedzip(bytes) }
  }
  return { kind: 'gedcom', text: new TextDecoder().decode(bytes) }
}
