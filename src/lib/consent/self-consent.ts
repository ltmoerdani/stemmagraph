/**
 * Pure self-service consent module (v408, VISION gap 3).
 * The data subject (family member) manages their own consent: the access
 * decision lives here, while ledger transactions stay behind a single door on
 * the server.
 *
 * Feasibility foundation PM 26 Oct 2026 (wake-169):
 * - POST /api/v1/members/:memberId/consent (owner-only, guard
 *   manage_invitations) is the only ledger write path; the rest of
 *   gap 3 (requesting and withdrawing consent by the data subject) does not exist yet.
 * - Member-user identity is verified with the resolveViewerRelation pattern
 *   (src/lib/privacy/viewer-relation.ts): FamilyMember.email vs
 *   User.email, trim/lowercase normalization.
 * - The append-only reducer in src/lib/consent/record.ts (grant, revoke,
 *   regrant) is reused as-is, unchanged.
 *
 * Contract v408: NO schema, reducer, existing owner route, or lockfile
 * changes. Pure module: no I/O, no dependencies.
 */

export type SelfConsentDenyReason = 'EMAIL_MISSING' | 'NOT_SELF';

export interface SelfConsentInput {
  /** Calling User's email (viewer). null/undefined means not recorded. */
  viewerEmail?: string | null;
  /** Target FamilyMember email. null/undefined means not recorded. */
  memberEmail?: string | null;
  /** Target FamilyMember id. */
  memberId: string;
  /** Member id from the URL path; must be identical. */
  targetMemberId: string;
}

export type SelfConsentAccess = { ok: true } | { ok: false; reason: SelfConsentDenyReason };

function normalizeEmail(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

/**
 * Self-service access decision: the caller may record consent
 * on the member only when the User email and the member email match (after
 * normalization) AND the member id from the path is identical to the target.
 *
 * The conservative decision is consistent with viewer-relation.ts: an empty
 * or mismatching email is rejected. A 403 does not leak whether the member
 * exists (anti-enumeration, v261-i pattern): the full reason only goes to the server log.
 */
export function resolveSelfConsentAccess(input: SelfConsentInput): SelfConsentAccess {
  const viewer = normalizeEmail(input.viewerEmail);
  const member = normalizeEmail(input.memberEmail);
  if (viewer.length === 0 || member.length === 0) {
    return { ok: false, reason: 'EMAIL_MISSING' };
  }
  if (input.memberId !== input.targetMemberId) {
    return { ok: false, reason: 'NOT_SELF' };
  }
  if (viewer !== member) {
 return { ok: false, reason: 'NOT_SELF' };
  }
  return { ok: true };
}
