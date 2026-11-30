/**
 * Byte-level charset gate for GEDCOM 7 import (STG v464 unit 1a).
 *
 * The GEDCOM 7.0 spec requires a UTF-8 encoded file, so every printable
 * Unicode character is valid. Only C0 outside the three EOL bytes
 * (09/0A/0D), DEL 0x7F, C1 0x80-0x9F, and the noncharacters U+FFFE/U+FFFF
 * are forbidden. ASCII is not an upper bound: accented letters and CJK
 * pass through. This gate is fail-closed: a single violation makes the
 * file rejected through a structured error list naming the byte offset
 * of the violation.
 *
 * A leading U+FEFF BOM is stripped before the check because it is
 * optional: an encoding marker, not data. The HEAD.CHAR tag is not
 * required because the CHAR tag was removed in GEDCOM 7; files with or
 * without a BOM both pass as long as their bytes are clean.
 *
 * Byte offsets are computed with the UTF-8 width per code point (1 byte
 * for ASCII, 2 bytes for U+0080-U+07FF, 4 bytes for astral) so error
 * messages stay correct when the payload comes from raw byte decoding.
 *
 * PURE module: no imports of server/, store/, UI, no filesystem.
 */

/** Charset violation category recognized by the gate. */
export type CharsetGateErrorCode =
  | 'c0_control'
  | 'del'
  | 'c1_control'
  | 'noncharacter';

/** A single charset violation: byte location, category, and ready-to-display message. */
export interface CharsetGateError {
  code: CharsetGateErrorCode;
  /** Byte offset (0-based, UTF-8 width) of the violation position. */
  byteOffset: number;
  /** Human-readable message that always names the byte offset. */
  message: string;
}

/** Clean file: BOM-free payload ready for further processing. */
export interface CharsetGateOk {
  ok: true;
  text: string;
}

/** Rejected file: fail-closed, one violation is enough. */
export interface CharsetGateReject {
  ok: false;
  errors: CharsetGateError[];
}

export type CharsetGateResult = CharsetGateOk | CharsetGateReject;

function formatCodePoint(cp: number): string {
  if (cp <= 0xff) return `0x${cp.toString(16).toUpperCase().padStart(2, '0')}`;
  return `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
}

function utf8Width(cp: number): number {
  if (cp <= 0x7f) return 1;
  if (cp <= 0x7ff) return 2;
  if (cp <= 0xffff) return 3;
  return 4;
}

const ALLOWED_CONTROL_BYTES = new Set([0x09, 0x0a, 0x0d]);

/**
 * Classify a single code point; null means it passes the gate. GEDCOM 7
 * requires UTF-8 so every printable Unicode character is valid:
 * ASCII is not an upper bound. Only C0 outside 09/0A/0D, DEL 0x7F, C1
 * 0x80-0x9F, and the noncharacters U+FFFE/U+FFFF are forbidden.
 */
function classifyForbidden(cp: number): CharsetGateErrorCode | null {
  if (ALLOWED_CONTROL_BYTES.has(cp)) return null;
  if (cp >= 0x80 && cp <= 0x9f) return 'c1_control';
  if (cp === 0x7f) return 'del';
  if (cp === 0xfffe || cp === 0xffff) return 'noncharacter';
  if (cp < 0x20) return 'c0_control';
  return null;
}

function categoryLabel(code: CharsetGateErrorCode): string {
  switch (code) {
    case 'c0_control':
      return 'C0 control outside 09/0A/0D';
    case 'del':
      return 'DEL 0x7F';
    case 'c1_control':
      return 'control C1 0x80-0x9F';
    case 'noncharacter':
      return 'noncharacter U+FFFE/U+FFFF';
  }
}

/**
 * Check the payload byte-level against the GEDCOM 7 spec, strip a leading
 * BOM when present, then return the clean payload or a fail-closed error list.
 */
export function runCharsetGate(payload: string): CharsetGateResult {
  const withoutBom = payload.startsWith('\uFEFF') ? payload.slice(1) : payload;
  const errors: CharsetGateError[] = [];
  let byteOffset = 0;
  for (const ch of withoutBom) {
    const cp = ch.codePointAt(0) as number;
    const code = classifyForbidden(cp);
    if (code !== null) {
      errors.push({
        code,
        byteOffset,
        message: `${formatCodePoint(cp)} at byte offset ${byteOffset} rejected: ${categoryLabel(code)} forbidden by the GEDCOM 7 spec.`,
      });
    }
    byteOffset += utf8Width(cp);
  }
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, text: withoutBom };
}
