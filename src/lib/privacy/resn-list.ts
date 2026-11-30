/**
 * GEDCOM 7 multi-value RESN handling (v130-i).
 *
 * The GEDCOM 7 ABNF defines RESN as a list of enum: one value or several comma
 * separated values. listDelim allows a separator with or without a space, so
 * the official maximal70.ged testfile form 'CONFIDENTIAL, LOCKED' as well as the
 * 'CONFIDENTIAL,LOCKED' form are both valid.
 *
 * This module is pure: no I/O, no dependencies other than the ResnLevel type
 * from resn.ts (v128).
 */

import type { ResnLevel } from './resn.js'
import { RESN_LEVELS } from './resn.js'

/**
 * Parse a raw RESN string into a ResnLevel list.
 *
 * - Split on commas, trim spaces on each item, drop empty items.
 * - Validate each item case-insensitively against the three-value enumset; an
 *   unknown item is ignored without error (malformed data does not widen
 *   access, it simply contributes nothing).
 * - null/undefined/empty returns []: no RESN recorded.
 */
export function parseResnList(raw: string | null | undefined): ResnLevel[] {
  if (raw == null) return []
  const out: ResnLevel[] = []
  for (const part of raw.split(',')) {
    const candidate = part.trim().toUpperCase()
    if (RESN_LEVELS.some((level) => level === candidate)) {
      out.push(candidate as ResnLevel)
    }
  }
  return out
}

/**
 * Assemble a ResnLevel list into a single RESN string.
 *
 * - Join with comma-space, byte-compatible with the official maximal70.ged
 *   testfile ('CONFIDENTIAL, LOCKED').
 * - An empty array returns '': no RESN value to write.
 */
export function serializeResnList(levels: ResnLevel[]): string {
  return levels.join(', ')
}

/**
 * Map a ResnLevel list to the internal privacyStatus.
 *
 * - Any non-empty combination returns 'private': every RESN enumset value
 *   means a restriction, and Stemmagraph only has two privacyStatus values in
 *   this phase.
 * - An empty array returns null: status unknown, the caller writes NULL to the
 *   DB. Consistent with the asymmetric safe default of v128.
 */
export function resnListToPrivacyStatus(
  levels: ResnLevel[],
): 'shared' | 'private' | null {
  if (levels.length === 0) return null
  return 'private'
}
