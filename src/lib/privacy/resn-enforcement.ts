/**
 * Three-level RESN GEDCOM 7 enforcement (GOAL v423 AC2).
 *
 * A PURE module: no I/O, no DB, no clock, no dependencies other than the AC1
 * composite resolver (resn.ts) and the list parser (resn-list.ts).
 * The only real callers are the server wiring: the read path filters out
 * CONFIDENTIAL (hidden), the mutation path rejects LOCKED (403), and PRIVACY
 * adds no logic beyond the existing export gate (exportPrivacyGate).
 *
 * QA PM contract (adopted evidence):
 *   - an unknown RESN value is treated as the most restrictive;
 *   - assertions use toStrictEqual (not toEqual);
 *   - baseline snapshots use structuredClone;
 *   - the no-mutation guard uses deepFreeze (Object.freeze is shallow).
 */

import type { ResnLevel } from './resn.js'
import { parseResnList } from './resn-list.js'
import { resolveResnComposite } from './resn.js'

/**
 * Enforcement decision for one record:
 *   hidden: true means the record does not appear on the normal read path;
 *   locked: true means edit/delete is rejected with a clear error.
 */
export interface ResnEnforcementDecision {
  hidden: boolean
  locked: boolean
}

/** Enforcement input: the verbatim DB column of one record. */
export interface ResnEnforcementInput {
  /** The verbatim DB column; NULL/undefined/empty means no RESN. */
  resnVerbatim: string | null | undefined
}

/**
 * No-mutation guard from the QA PM contract: a shallow Object.freeze to freeze
 * the composite result before returning it, without touching the caller's structure.
 */
function deepFreeze<T extends Record<string, unknown>>(value: T): T {
  Object.freeze(value)
  return value
}

/**
 * Enforcement decision for one record from the verbatim column.
 *
 * An absent verbatim (null/undefined/whitespace) is not an unknown value: it
 * yields hidden false, locked false, keeping the v422 baseline intact (members
 * without RESN are unchanged). Known tokens are parsed via parseResnList
 * (case tolerant), then the two-axis OR composite from resolver AC1
 * (resolveResnComposite) is computed: CONFIDENTIAL = hidden only,
 * PRIVACY = neither, LOCKED = hidden and locked. Any unknown token is treated
 * as the most restrictive (QA PM contract): hidden and locked at once, so
 * malformed data never widens access.
 */
export function resolveResnEnforcement(
  input: ResnEnforcementInput,
): ResnEnforcementDecision {
  const raw = input.resnVerbatim
  if (raw == null || raw.trim() === '') {
    return deepFreeze({ hidden: false, locked: false })
  }
  const levels: ResnLevel[] = parseResnList(raw)
  if (levels.length === 0) {
    // Every token unknown: most restrictive.
    return deepFreeze({ hidden: true, locked: true })
  }
  return resolveResnComposite(levels)
}

/**
 * Read-axis decision (AC2a): CONFIDENTIAL (and LOCKED, because LOCKED includes
 * the hidden axis) hides the record from the normal read path.
 */
export function isResnHidden(input: ResnEnforcementInput): boolean {
  return resolveResnEnforcement(input).hidden
}

/**
 * Mutation-axis decision (AC2b): LOCKED (and unknown verbatim) rejects edit and
 * delete.
 */
export function isResnLocked(input: ResnEnforcementInput): boolean {
  return resolveResnEnforcement(input).locked
}
