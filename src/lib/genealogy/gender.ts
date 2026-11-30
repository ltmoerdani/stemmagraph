/**
 * Genealogy-grade gender model: replace the binary with 4 values.
 * M = male, F = female, X = other/nonbinary, U = unknown (default).
 * The GEDCOM 7 SEX enumset accepts M, F, X, U.
 * Pure module: no import from server/.
 */

export type Gender = 'M' | 'F' | 'X' | 'U'

export const DEFAULT_GENDER: Gender = 'U'

/**
 * Normalize free text to Gender.
 * male/m become M, female/f become F, other/x/nonbinary become X,
 * everything else (including null/undefined/foreign text) becomes U.
 */
export function normalizeGender(input: string | null | undefined): Gender {
  if (input === null || input === undefined) return DEFAULT_GENDER
  const value = String(input).trim().toLowerCase()
  switch (value) {
    case 'male':
    case 'm':
      return 'M'
    case 'female':
    case 'f':
      return 'F'
    case 'other':
    case 'x':
    case 'nonbinary':
    case 'non-binary':
      return 'X'
    default:
      return DEFAULT_GENDER
  }
}

/** Serialize to a GEDCOM 7 SEX value (enumset M/F/X/U). */
export function toGedcomSex(g: Gender): string {
  switch (g) {
    case 'M':
    case 'F':
    case 'X':
    case 'U':
      return g
    default:
      return DEFAULT_GENDER
  }
}

/**
 * resolveSexGed (v262): prefer the verbatim SEX from the source, with an
 * explicit fallback to the gender model. sexGed is used as-is when its value
 * is in the GEDCOM 7 SEX enumset (M/F/X/U, case-sensitive); any other value
 * (foreign phrase, empty, null, undefined) falls back to the old path
 * toGedcomSex(normalizeGender(gender)) so legacy data still
 * exports as before v262. Pure: no side effects.
 */
export function resolveSexGed(
  sexGed: string | null | undefined,
  gender: string | null | undefined,
): string {
  if (sexGed === 'M' || sexGed === 'F' || sexGed === 'X' || sexGed === 'U') {
    return sexGed
  }
  return toGedcomSex(normalizeGender(gender))
}
