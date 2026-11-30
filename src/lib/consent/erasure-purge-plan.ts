/**
 * Pure purge-plan executor module for erasure phase I (STG v122-i).
 * Once an erasure request reaches COMPLETED (see erasure.ts), the subject's
 * personal data must be reduced before the 30-day deadline expires. This module
 * builds the redaction plan (purge plan) and applies it to the member object
 * as a pure function with no IO, so phase II (endpoint wiring and
 * persistence) only needs to call it and store the result.
 * No external imports, consistent with the other consent modules.
 */

import { ErasureError } from './erasure';

/**
 * List of FamilyMember PII fields targeted for redaction in this phase.
 * The order is fixed and used exactly as-is in the plan; core identity
 * fields (name, birthDate, gender, isAlive, privacyStatus) are NOT purge
 * targets in this phase and must not be touched.
 */
export const ERASURE_PURGE_FIELDS = [
  'email',
  'phone',
  'photoUrl',
  'currentLocation',
  'notes',
] as const;

export type ErasurePurgeField = (typeof ERASURE_PURGE_FIELDS)[number];

/** Redaction plan for a single member: what is deleted, when, and its deadline. */
export interface ErasurePurgePlan {
  memberId: string;
  completedAt: string; // ISO 8601
  dueAt: string; // ISO 8601, requestedAt + 30 days
  fields: string[]; // fixed order, no duplicates
}

function requireIso(value: string, label: string): void {
  if (Number.isNaN(Date.parse(value))) {
    throw new Error(`${label} is not a valid ISO 8601 timestamp: ${String(value)}`);
  }
}

/**
 * Build the redaction plan for a member whose erasure is complete.
 * fields always contains exactly the 5 target PII fields in fixed order.
 * Invalid input (empty memberId, broken timestamp) is thrown as a
 * plain Error, consistent with the erasure.ts pattern.
 */
export function buildErasurePurgePlan(state: {
  memberId: string;
  completedAt: string;
  dueAt: string;
}): ErasurePurgePlan {
  if (!state.memberId || state.memberId.trim().length === 0) {
    throw new Error('memberId is required');
  }
  requireIso(state.completedAt, 'completedAt');
  requireIso(state.dueAt, 'dueAt');
  return {
    memberId: state.memberId,
    completedAt: state.completedAt,
    dueAt: state.dueAt,
    fields: [...ERASURE_PURGE_FIELDS],
  };
}

/**
 * Apply the redaction plan to the member object. Returns a new copy;
 * the original object is never mutated. Only fields listed in the plan and
 * part of the purge target list are nulled, the rest is left intact.
 * A plan targeting a field outside the list is rejected with a plain Error
 * so the member's core identity can never be erased by accident.
 */
export function applyErasurePurgePlan<T>(member: T, plan: ErasurePurgePlan): T {
  if (!Array.isArray(plan.fields) || plan.fields.length === 0) {
    throw new Error('plan.fields must contain the list of purge target fields');
  }
  const allowed = new Set<string>(ERASURE_PURGE_FIELDS);
  for (const field of plan.fields) {
    if (!allowed.has(field)) {
      throw new Error(`field ${String(field)} is not a purge target in this phase`);
    }
  }
  const copy = { ...(member as Record<string, unknown>) } as Record<string, unknown>;
  for (const field of plan.fields) {
    copy[field] = null;
  }
  return copy as unknown as T;
}

/**
 * Check whether the redaction deadline is due. Exactly at dueAt is already
 * considered due because the regulatory promise holds until that limit,
 * not after it. Both values must be valid ISO 8601.
 */
export function isErasurePurgeDue(dueAt: string, nowIso: string): boolean {
  requireIso(dueAt, 'dueAt');
  requireIso(nowIso, 'nowIso');
  return Date.parse(nowIso) >= Date.parse(dueAt);
}

/**
 * COMPLETED transition gate for purge: valid when the dueAt deadline has
 * passed OR completedAt is not earlier than requestedAt. Violating both
 * means the redaction was recorded before its time, thrown as an
 * ErasureError so phase II endpoints can map it to a 409 response.
 * Broken timestamps remain plain Errors per the erasure.ts pattern.
 */
export function assertErasurePurgeAllowed(state: {
  requestedAt: string;
  completedAt: string;
  dueAt: string;
}): void {
  requireIso(state.requestedAt, 'requestedAt');
  requireIso(state.completedAt, 'completedAt');
  requireIso(state.dueAt, 'dueAt');
  const deadlinePassed = Date.parse(state.dueAt) <= Date.parse(state.completedAt);
  const completedNotEarly = Date.parse(state.completedAt) >= Date.parse(state.requestedAt);
  if (!deadlinePassed && !completedNotEarly) {
    throw new ErasureError(
      'purge rejected: dueAt has not passed and completedAt is earlier than requestedAt',
    );
  }
}
