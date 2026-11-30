/**
 * Initial privacy status resolution for members newly imported from GEDCOM.
 *
 * PURE module: no external imports, no side effects, easy to test.
 * Used by the import pipeline to derive the privacy status before data
 * reaches the existing export gate.
 */

export interface LivingPrivacyInput {
  privacyStatus?: 'shared' | 'private';
  livingSuggested?: boolean;
}

/**
 * Resolution rules:
 *
 * 1. An explicit privacyStatus ('shared' or 'private') ALWAYS wins intact,
 *    whatever livingSuggested says. Values from the import plan are respected.
 * 2. When privacyStatus is empty and livingSuggested === true, the result is
 *    'private'. This is the safe assume-living default.
 *
 *    Precedent: webtrees does something similar. An individual without a death
 *    record (DEAT tag) is conservatively treated as living, and its data is
 *    then hidden from unauthorized visitors.
 *
 *    Product direction: VISION gap 3, cross-generation consent. Living members
 *    imported without a death signal must not leak to the public before the owner
 *    gives consent. The 'private' default keeps the data safe
 *    and can be relaxed to 'shared' through the consent flow later.
 *
 * 3. Otherwise (deceased or no signal at all) the result is undefined.
 *    The caller leaves the column NULL in the database. The existing export
 *    gate already redacts NULL-status living members, so NULL here is safe.
 */
export function resolveInitialPrivacyStatus(
  input: LivingPrivacyInput,
): 'shared' | 'private' | undefined {
  if (input.privacyStatus === 'shared' || input.privacyStatus === 'private') {
    return input.privacyStatus;
  }

  if (input.livingSuggested === true) {
    return 'private';
  }

  return undefined;
}
