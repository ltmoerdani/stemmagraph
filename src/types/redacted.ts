/**
 * Redacted member payload types (relationship privacy phase ii).
 * PURE module: union type and pure type guard, ZERO side effects.
 *
 * v261-ii contract: DO NOT touch relationship-privacy.ts, member-redaction.ts,
 * viewer-relation.ts, exportPrivacyGate.ts, schema, lockfile, server/index.ts.
 *
 * Background: the server read path (v261-i) can return NameOnlyMember (6
 * fields) for members whose visibility is name-only, so client consumption
 * must be safe against a subset payload: birthDate absent, gender and
 * generation nullable.
 */

import type { FamilyMemberRecord } from '../lib/adapters';
import type { NameOnlyMember } from '../lib/privacy/member-redaction';

/**
 * Member payload from the read path: full shape (FamilyMemberRecord) or the
 * name-only redacted shape (NameOnlyMember, 6 fields).
 */
export type RedactedMemberPayload = FamilyMemberRecord | NameOnlyMember;

/**
 * Pure type guard: distinguishes NameOnlyMember from FamilyMemberRecord.
 * Detects via absence of the birthDate key (NameOnlyMember does not have it)
 * PLUS nullable gender/generation, per the v261-ii contract.
 */
export function isNameOnlyMember(payload: RedactedMemberPayload): payload is NameOnlyMember {
  if (payload === null || typeof payload !== 'object') return false;
  if ('birthDate' in payload) return false;
  const candidate = payload as Partial<NameOnlyMember>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.treeId === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.isAlive === 'boolean' &&
    ('generation' in candidate) &&
    ('gender' in candidate)
 );
}
