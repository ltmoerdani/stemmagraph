// Pure mapping module for non-core GEDCOM 7 relation enums (v159 phase ii):
// STAT on FAMC, PEDI on INDIVIDUAL, and VALUE on ADOP.
// String level only: no react/zustand/prisma imports, no I/O,
// no side effects, deterministic. The GEDCOM 7 enum is case-sensitive and
// not normalized (source: GEDCOM 7.0.18 spec section 3.4,
// diverifikasi 25 Sep 2026).

/** STAT enum values on the FAMC sub-structure. */
export type FamcStat = 'PROVEN' | 'CHALLENGED' | 'DISPROVEN';

/** PEDI enum values on the INDIVIDUAL.FAMC.PEDI path. */
export type Pedi = 'ADOPTED' | 'BIRTH' | 'FOSTER' | 'SEALING' | 'OTHER';

/** VALUE enum values on ADOP (adoption by the husband, wife, or both). */
export type AdopValue = 'HUSB' | 'WIFE' | 'BOTH';

/** Enum resolution result: the parsed value, raw phrase when unknown. */
export type EnumResolution<T extends string> = {
  value: T | null;
  phrase: string | null;
  raw: string;
  known: boolean;
};

/** Valid FAMC STAT values per GEDCOM 7.0.18 spec section 3.4. */
export const FAMC_STAT_VALUES = ['PROVEN', 'CHALLENGED', 'DISPROVEN'] as const;

/** Valid PEDI values per GEDCOM 7.0.18 spec section 3.4. */
export const PEDI_VALUES = [
  'ADOPTED',
  'BIRTH',
  'FOSTER',
  'SEALING',
  'OTHER',
] as const;

/** Valid VALUE values on ADOP per GEDCOM 7.0.18 spec section 3.4. */
export const ADOP_VALUES = ['HUSB', 'WIFE', 'BOTH'] as const;

/**
 * Generic resolution: match raw exactly (case-sensitive, no trim)
 * against the value list. Known value: filled value, phrase null.
 * Otherwise: value null and phrase holds the raw text as-is.
 * A phrase prefixed with an underscore is not processed specially at this level;
 * its original shape stays stored in raw.
 */
function resolveEnumValue<T extends string>(
  values: readonly T[],
  raw: string,
): EnumResolution<T> {
  const known = (values as readonly string[]).includes(raw);
  if (known) {
    return { value: raw as T, phrase: null, raw, known: true };
  }
  return { value: null, phrase: raw, raw, known: false };
}

/** Resolves the STAT value on FAMC. */
export function resolveFamcStat(raw: string): EnumResolution<FamcStat> {
  return resolveEnumValue(FAMC_STAT_VALUES, raw);
}

/** Resolves the PEDI value on FAMC. */
export function resolvePedi(raw: string): EnumResolution<Pedi> {
  return resolveEnumValue(PEDI_VALUES, raw);
}

/** Resolves the VALUE value on ADOP. */
export function resolveAdop(raw: string): EnumResolution<AdopValue> {
  return resolveEnumValue(ADOP_VALUES, raw);
}
