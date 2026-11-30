/**
 * v445 phase 2: visibility resolution that reads the family settings.
 * A wrapper over the phase 1 resolveRelationshipVisibility WITHOUT changing any
 * phase 1 module: relationship-privacy.ts, member-redaction.ts and
 * exportPrivacyGate.ts stay as they were.
 *
 * Phase 2 additions:
 * - posthumous: a deceased member past N years since deathDate reads in full.
 *   Below the limit the phase 1 living-rule applies (full only when
 *   privacyStatus is shared). An empty deathDate = living-rule.
 * - name-only mode on paths beyond the distance limit is decided by the route
 *   caller (payload); the wrapper only provides the per-member decision.
 *
 * PURE: no imports other than the privacy modules, no side effects.
 */

import {
  resolveRelationshipVisibility,
  type RelationshipVisibility,
  type ViewerRelation,
} from './relationship-privacy'
import { isPosthumouslyPublic, type FamilyPrivacySettingsValue } from './family-privacy-settings'

export interface VisibilityWithSettingsInput {
  viewerRelation: ViewerRelation
  privacyStatus?: 'shared' | 'private' | null
  /** The isAlive column in the DB: false means there is a death record. */
  isAlive: boolean
  /** YYYY-MM-DD or null; empty means living-rule. */
  deathDate?: string | null
}

/**
 * Visibility decision with the family settings:
 * 1. self is always full (phase 1 rule).
 * 2. Deceased and already past N posthumous years => full.
 * 3. Deceased below the limit (or empty deathDate) => the phase 1 living-rule
 *    is evaluated as-is (a shared privacyStatus stays full).
 * 4. Living => the phase 1 rules unchanged.
 */
export function resolveVisibilityWithSettings(
  input: VisibilityWithSettingsInput,
  settings: FamilyPrivacySettingsValue,
  now: Date,
): RelationshipVisibility {
  if (input.viewerRelation === 'self') return 'full'
  if (!input.isAlive) {
    if (isPosthumouslyPublic(input.deathDate, settings.posthumousYears, now)) return 'full'
    // Below the posthumous limit: treat as living (privacy stays protected
    // during mourning), except for explicit shared consent.
    if (input.privacyStatus === 'shared') return 'full'
    return input.viewerRelation === 'partner' ||
      input.viewerRelation === 'child' ||
      input.viewerRelation === 'parent'
      ? 'name-only'
      : 'hidden'
  }
  return resolveRelationshipVisibility({
    viewerRelation: input.viewerRelation,
    privacyStatus: input.privacyStatus,
    isAlive: input.isAlive,
  })
}
