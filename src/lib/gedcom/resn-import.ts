// RESN import delegation to the pure function in privacy/resn (v128-ii-a).
import { resnToPrivacyStatus } from '../privacy/resn'

export function privacyStatusFromResn(resn: string | null | undefined): 'private' | null {
  return resnToPrivacyStatus(resn)
}

/**
 * Multi-value RESN adapter for GEDCOM import (v130-i).
 *
 * Pure bridge between the raw RESN payload from GEDCOM line parsing
 * (v128-ii-d carries the verbatim value, e.g. 'CONFIDENTIAL, LOCKED')
 * and the internal Stemmagraph privacyStatus.
 *
 * This phase ONLY provides pure functions. The real call site in
 * importIndividuals.ts is phase ii scope; here there is no
 * wiring, no I/O.
 */

import { parseResnList, resnListToPrivacyStatus } from '../privacy/resn-list'

/**
 * Maps a raw RESN value (single or multi-value) to
 * privacyStatus.
 *
 * - 'CONFIDENTIAL, LOCKED' and 'CONFIDENTIAL,LOCKED' both
 *   return 'private' (the official multi-value form in the maximal70.ged
 *   testfile now maps, no longer falling back to the null default).
 * - A single valid value ('CONFIDENTIAL'/'PRIVACY'/'LOCKED', tolerant of
 *   case) returns 'private', consistent with resnToPrivacyStatus v128.
 * - Unknown items are ignored; when every item is unknown,
 *   null/undefined/empty, the result is null: no RESN recorded.
 */
export function applyResnToPrivacyStatus(
  raw: string | null | undefined,
): 'shared' | 'private' | null {
  return resnListToPrivacyStatus(parseResnList(raw))
}
