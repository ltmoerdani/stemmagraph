/**
 * Mapping GEDCOM 7 RESN to Stemmagraph privacyStatus (v128-i).
 *
 * RESN in GEDCOM 7 is an enumset with EXACTLY three values:
 *   CONFIDENTIAL, PRIVACY, LOCKED (see notes/269).
 *
 * Stemmagraph privacyStatus only has two values in this phase:
 *   'shared' | 'private' (schema line 130; NULL means not recorded yet, and the
 *   export gate treats NULL on a living member as redact, see
 *   exportPrivacyGate.ts).
 *
 * The evaluation order follows the webtrees pattern (notes/269): an explicit
 * RESN on the individual wins over the global preference.
 */

export type ResnLevel = 'CONFIDENTIAL' | 'PRIVACY' | 'LOCKED'

export const RESN_LEVELS: readonly ResnLevel[] = [
  'CONFIDENTIAL',
  'PRIVACY',
  'LOCKED',
]

/**
 * Convert the internal privacyStatus to a RESN value for GEDCOM output.
 *
 * - 'shared' returns null: explicit consent was given, so no RESN is written
 *   to the output (there is no restriction to announce to the file recipient).
 * - 'private' returns 'PRIVACY'.
 * - null/undefined returns 'PRIVACY' as the safe default, consistent with the
 *   export gate that redacts NULL living members.
 * - Any unknown value returns 'PRIVACY': malformed data never widens access.
 */
export function privacyStatusToResn(
  status: string | null | undefined,
): 'PRIVACY' | null {
  if (status === 'shared') return null
  return 'PRIVACY'
}

/**
 * Convert a RESN value from a GEDCOM file to the internal privacyStatus.
 *
 * - Any valid RESN value of the three-value enumset returns 'private'.
 *   Matching is case-sensitive per the spec; lowercase forms are tolerated
 *   because some older tools write them that way.
 * - null/undefined/empty returns null: status unknown, the caller writes NULL
 *   to the DB.
 *
 * MAPPING DIRECTION NOTE (intentional safe default):
 * This two-way mapping is ONE-WAY for 'shared'. A shared round-trip yields
 * NULL, not 'shared' again, because there is no way to reconstruct consent
 * from a file without RESN. An import back without RESN falls to NULL, and
 * NULL on a living member is reduced by the export gate, so it never leaks.
 *
 * LOCKED, CONFIDENTIAL, and PRIVACY all map to 'private' because Stemmagraph
 * only has two privacyStatus values in this phase. Granular refinement waits
 * for the next consent iteration.
 */
export function resnToPrivacyStatus(
  resn: string | null | undefined,
): 'private' | null {
  if (resn == null) return null
  switch (resn.toUpperCase()) {
    case 'CONFIDENTIAL':
    case 'PRIVACY':
    case 'LOCKED':
      return 'private'
    default:
      return null
  }
}

/**
 * Multi-value RESN composite resolver (GOAL v423 AC1).
 *
 * Input is a set of RESN values from a GEDCOM 7 List of Enum, comma or
 * space separated, already parsed using parseResnList (resn-list.ts v130).
 * The composite output is the most restrictive, with an OR merge per axis:
 *   hidden: true when there is CONFIDENTIAL or stricter (LOCKED);
 *   locked: true when there is LOCKED.
 * Gramps evidence contract:
 *   LOCKED OR PRIVACY      = LOCKED (locked axis rises, hidden follows
 *     because LOCKED is already hidden)
 *   empty OR PRIVACY      = PRIVACY (hidden false, locked false)
 *   LOCKED OR CONFIDENTIAL = LOCKED for the mutation axis, while
 *     CONFIDENTIAL stays hidden for the read axis: two independent axes,
 *     the OR merge yields { hidden: true, locked: true }.
 *
 * Pure: no I/O, no dependencies, never mutates the input.
 * An empty string item in the list is rejected with a clear error; duplicates
 * are deduped idempotently; PRIVACY adds no logic beyond the existing gate
 * (the policy icon).
 */
export interface ResnComposite {
  hidden: boolean
  locked: boolean
}

export function resolveResnComposite(levels: ResnLevel[]): ResnComposite {
  const seen = new Set<ResnLevel>()
  for (const level of levels) {
    if (level == null || (typeof level === 'string' && level.trim() === '')) {
      throw new Error(
        'RESN with an empty item rejected: each item must be one of the enumset values CONFIDENTIAL, PRIVACY, or LOCKED',
      )
    }
    seen.add(level)
  }
  return {
    hidden: seen.has('CONFIDENTIAL') || seen.has('LOCKED'),
    locked: seen.has('LOCKED'),
  }
}
