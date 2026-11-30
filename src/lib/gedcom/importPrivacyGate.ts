/**
 * Import privacy gate (pure module).
 *
 * Assesses whether an individual from an imported GEDCOM file should
 * be treated as living. This module is PURE: it does not touch
 * applyImportPlan, importPipeline, schema, server, UI, store, or lockfile.
 *
 * Rules (safe default, consistent with isLiving in exportPrivacyGate):
 * - A deathDate exists: not living.
 * - No deathDate: living (true), whatever the birthDate state.
 *   No age reasoning; birthDate is only passed along when needed.
 * - RESN CONFIDENTIAL/PRIVACY/LOCKED is not filtered or modified here;
 *   the living assessment still runs normally and resn is passed through intact
 *   by the caller (applyResnToPrivacyStatus in resn-import.ts).
 */

export interface ImportPrivacyInput {
  id: string;
  deathDate?: unknown;
  birthDate?: unknown;
  resn?: unknown;
}

export interface ImportPrivacyAssessment {
  id: string;
  livingSuggested: boolean;
}

export interface AssessImportPrivacyOptions {
  /** Forces the living result; wins over the deathDate assessment. */
  livingOverride?: boolean;
}

/** A value counts as present when it is not undefined/null/empty string. */
function hasValue(value: unknown): boolean {
  return value !== undefined && value !== null && value !== '';
}

export function assessImportPrivacy(
  individual: ImportPrivacyInput,
  options: AssessImportPrivacyOptions = {},
): ImportPrivacyAssessment {
  const override = options.livingOverride;
  if (typeof override === 'boolean') {
    return { id: individual.id, livingSuggested: override };
  }
  const hasDeathDate = hasValue(individual.deathDate);
  return { id: individual.id, livingSuggested: !hasDeathDate };
}
