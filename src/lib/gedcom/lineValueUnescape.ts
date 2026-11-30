/**
 * At-sign escape reverser for import payloads (STG v465 unit A1,
 * import side).
 *
 * The app export doubles the @ character in payloads so it is not
 * confused with the pointer delimiters (@...@), so the original value
 * '@Riwayat' is stored as '@@Riwayat' in the GEDCOM file (finding wake-350:
 * the vendor export already doubles a leading @). On import, that doubling
 * at the start of the payload must be reversed: '@@Riwayat' reads as
 * '@Riwayat'. A pure doubling of '@@' reads as '@'. A single @ in the middle of
 * text (e.g. 'me@example.com') is not an escape result and stays intact.
 *
 * This session only covers the start of the payload; a '@@' pattern in the middle of
 * the text is deferred to the next session together with the unit 1c uniform-pattern errors.
 *
 * PURE module: no server/, store/, or UI imports, no filesystem.
 */

/** Collapses a doubled '@' at the start of the payload into a single '@'. */
export function unescapeLineValue(value: string): string {
  if (value.startsWith('@@')) {
    return '@' + value.slice(2);
  }
  return value;
}
