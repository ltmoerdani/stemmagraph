// Pure ICS feed token lifecycle math (v400 automatic token rotation with
// a grace period, Pillar 6 privacy continuation v394/v396).
//
// This module is deliberately I/O free: no database, no HTTP, no React.
// It answers the three questions shared by the feed handler,
// the rotate/revoke routes, and the automatic rotation scheduler, so those three
// surfaces cannot interpret age and grace differently:
// (1) when a token's age starts counting, (2) whether the active token
// is old enough for automatic rotation, (3) whether the prev token is still
// within its grace period. The clock pattern matches src/lib/digest/window.ts:
// a broken date value is never silently treated as valid.

const DAY_MS = 86_400_000;

/** How long the old URL (the prev token) is still answered with 200 after rotation. */
export const ICS_TOKEN_GRACE_DAYS = 7;

/** Maximum age of the active token before the scheduler rotates it automatically. */
export const ICS_TOKEN_MAX_AGE_DAYS = 90;

/** Token age counts from here: rotatedAt, falling back to createdAt. */
export interface TokenAgeInput {
  /** Moment of the last rotation; null on a token that was never rotated. */
  readonly rotatedAt: Date | string | null;
  /** Moment the tree was created; a NOT NULL column, so an always-present fallback. */
  readonly createdAt: Date | string;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

/**
 * Start point for computing token age: rotatedAt when valid, otherwise
 * createdAt. A null or broken rotatedAt falls back to createdAt;
 * a broken createdAt throws a TypeError because a token age from a broken
 * clock means a wrong rotation decision (fail closed, the
 * weeklyWindow pattern). Verified through pure module tests.
 */
export function tokenAgeStart(token: TokenAgeInput): Date {
  const rotated = token.rotatedAt === null ? null : toDate(token.rotatedAt);
  if (rotated !== null && !Number.isNaN(rotated.getTime())) return rotated;
  const created = toDate(token.createdAt);
  if (Number.isNaN(created.getTime())) {
    throw new TypeError('tokenAgeStart: createdAt must be a valid Date or ISO string');
  }
  return created;
}

/**
 * Scheduler auto-rotation guard: true only when the token age since
 * tokenAgeStart has ALREADY EXCEEDED 90 full days (age > max; exactly 90 days
 * is still retained). One idempotent pass: calling it repeatedly on the same
 * clock yields the same decision.
 */
export function isTokenDueForRotation(token: TokenAgeInput, now: Date | string): boolean {
  const at = toDate(now);
  if (Number.isNaN(at.getTime())) {
    throw new TypeError('isTokenDueForRotation: now must be a valid Date or ISO string');
  }
  const start = tokenAgeStart(token);
  return at.getTime() - start.getTime() > ICS_TOKEN_MAX_AGE_DAYS * DAY_MS;
}

/**
 * Grace guard in the feed handler: the prev token is only valid when rotatedAt exists
 * and the age since rotation has NOT YET EXCEEDED 7 days (exactly 7 days is still
 * valid, after that 404). A null or broken rotatedAt fails closed:
 * a prev token without a trustworthy timestamp is never approved.
 */
export function isPrevTokenWithinGrace(
  rotatedAt: Date | string | null,
  now: Date | string,
): boolean {
  if (rotatedAt === null) return false;
  const rotated = toDate(rotatedAt);
  if (Number.isNaN(rotated.getTime())) return false;
  const at = toDate(now);
  if (Number.isNaN(at.getTime())) return false;
  return at.getTime() - rotated.getTime() <= ICS_TOKEN_GRACE_DAYS * DAY_MS;
}
