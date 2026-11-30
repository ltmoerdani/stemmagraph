/**
 * v417 phase 1: single entry point for GEDCOM preview upload validation.
 *
 * The mini multipart parser in src/lib/photo/multipart.ts does not keep the
 * filename (only the field name), while GEDCOM preview requires the
 * .ged/.gdz extension from the client file name. This module wraps
 * parseMultipart then extracts the filename from the first part header
 * in the raw body (the segment before CRLF CRLF, so file content can never
 * be matched accidentally).
 *
 * PURE module: no DB, no server, no filesystem, never throws.
 */
import { parseMultipart } from '../photo/multipart';

export type GedcomUploadRejectReason = 'NO_FILE' | 'NO_FILENAME' | 'BAD_EXTENSION';

export type GedcomUploadParseResult =
  | { ok: true; fileName: string; bytes: Uint8Array }
  | { ok: false; reason: GedcomUploadRejectReason };

/** File extensions valid for GEDCOM preview (AC1 v417). */
const GEDCOM_PREVIEW_EXT_RE = /\.(ged|gdz)$/i;

export function parseGedcomUpload(
  raw: Uint8Array,
  contentType: string | undefined,
): GedcomUploadParseResult {
  const parsed = parseMultipart(raw, contentType);
  const file = parsed?.file ?? null;
  if (file === null || file.bytes.length === 0) {
    return { ok: false, reason: 'NO_FILE' };
  }

  // The filename is only searched in the first part header (before the first
  // header-body separator) so file content cannot spoof
  // the filename search.
  const sep = raw.length >= 4 ? indexOfHeaderSep(raw) : -1;
  const headerArea = sep > 0 ? new TextDecoder('latin1').decode(raw.subarray(0, sep)) : '';
  const m = /filename="([^"]*)"/i.exec(headerArea);
  if (m === null || m[1] === '') {
    return { ok: false, reason: 'NO_FILENAME' };
  }
  const fileName = m[1];
  if (!GEDCOM_PREVIEW_EXT_RE.test(fileName)) {
    return { ok: false, reason: 'BAD_EXTENSION' };
  }
  return { ok: true, fileName, bytes: file.bytes };
}

function indexOfHeaderSep(raw: Uint8Array): number {
  for (let i = 0; i + 4 <= raw.length; i++) {
    if (
      raw[i] === 0x0d && raw[i + 1] === 0x0a &&
      raw[i + 2] === 0x0d && raw[i + 3] === 0x0a
    ) {
      return i;
    }
  }
  return -1;
}

/**
 * Lightweight GEDCOM document check: a valid document has at least a HEAD
 * record at level 0 (GEDCOM 7 spec chapter 2.6). Used to reject random
 * non-GEDCOM files before the pipeline runs (stable 400).
 */
export function looksLikeGedcom(text: string): boolean {
  return /(?:^|\n)\s*0\s+HEAD\b/.test(text);
}
