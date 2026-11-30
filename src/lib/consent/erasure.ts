/**
 * Pure module for the phase I erasure flow (S-09b-i).
 * Right to be forgotten for living people: Indonesian PDP Law 27/2022 Article 13
 * and GDPR Art. 17 give data subjects the right to erasure with a 30-day
 * compliance deadline. The REQUESTED, COMPLETED, or CANCELLED state machine runs
 * here as a pure function with no IO, so phase II (endpoint wiring) only needs to
 * call it and map the result.
 * No external imports, consistent with the other consent modules.
 */

export type ErasureStatus = 'REQUESTED' | 'COMPLETED' | 'CANCELLED';

export interface ErasureRequest {
  memberId: string;
  requestedAt: string; // ISO 8601
  dueAt: string; // ISO 8601, requestedAt + 30 days
  status: ErasureStatus;
  completedAt?: string; // ISO 8601, set when COMPLETED
  cancelledAt?: string; // ISO 8601, set when CANCELLED
}

/**
 * Domain error for illegal erasure state machine transitions.
 * Same pattern as ConsentLedgerError: bad input validation uses a plain Error,
 * while transition rule violations use a domain error so that phase II endpoints
 * can map them to distinct response codes without guessing from the message.
 */
export class ErasureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ErasureError';
  }
}

/** Compliance deadline for the right to erasure: 30 days from the request (PDP Law, GDPR). */
export const ERASURE_DEADLINE_DAYS = 30;

const ERASURE_DEADLINE_MS = ERASURE_DEADLINE_DAYS * 24 * 60 * 60 * 1000;

function addDeadlineMs(iso: string): string {
  return new Date(Date.parse(iso) + ERASURE_DEADLINE_MS).toISOString();
}

function requireIso(value: string, label: string): void {
  if (Number.isNaN(Date.parse(value))) {
    throw new Error(`${label} is not a valid ISO 8601 timestamp: ${String(value)}`);
  }
}

/**
 * dueAt is considered valid when it does not exceed the 30-day deadline from
 * requestedAt. Exceeding it means the regulatory promise is broken, so it is
 * thrown as an ErasureError to prevent it from ever being persisted.
 */
export function assertErasureDeadline(requestedAt: string, dueAt: string): void {
  requireIso(requestedAt, 'requestedAt');
  requireIso(dueAt, 'dueAt');
  const spanMs = Date.parse(dueAt) - Date.parse(requestedAt);
  if (spanMs > ERASURE_DEADLINE_MS) {
    throw new ErasureError(
      `dueAt exceeds the deadline: span ${spanMs} ms, maximum ${ERASURE_DEADLINE_MS} ms (${ERASURE_DEADLINE_DAYS} days)`,
    );
  }
}

/**
 * Create a new erasure request with status REQUESTED.
 * dueAt is computed as exactly requestedAt + 30 days per PDP Law 27/2022
 * and the GDPR right to erasure. Input validation uses a plain Error.
 */
export function createErasureRequest(memberId: string, requestedAt: string): ErasureRequest {
  if (!memberId || memberId.trim().length === 0) {
    throw new Error('memberId is required');
  }
  requireIso(requestedAt, 'requestedAt');
  const dueAt = addDeadlineMs(requestedAt);
  assertErasureDeadline(requestedAt, dueAt);
  return { memberId, requestedAt, dueAt, status: 'REQUESTED' };
}

/**
 * Complete an erasure request. Only valid from status REQUESTED;
 * COMPLETED and CANCELLED are final statuses that cannot be rolled back, and
 * violating that throws an ErasureError. completedAt must not be earlier
 * than requestedAt.
 */
export function completeErasureRequest(
  request: ErasureRequest,
  completedAt: string,
): ErasureRequest {
  if (request.status !== 'REQUESTED') {
    throw new ErasureError(
      `complete rejected: request for member ${request.memberId} is already ${request.status}`, 
    );
  }
  requireIso(completedAt, 'completedAt');
  if (Date.parse(completedAt) < Date.parse(request.requestedAt)) {
    throw new Error('completedAt must not be earlier than requestedAt');
  }
  return { ...request, status: 'COMPLETED', completedAt };
}

/**
 * Cancel an erasure request (for example when the subject withdraws it).
 * Only valid from status REQUESTED; cancelling a request that is already
 * COMPLETED is plainly contradictory and throws an ErasureError.
 */
export function cancelErasureRequest(
  request: ErasureRequest,
  cancelledAt: string,
): ErasureRequest {
  if (request.status !== 'REQUESTED') {
    throw new ErasureError(
      `cancel rejected: request for member ${request.memberId} is already ${request.status}`,
    );
  }
  requireIso(cancelledAt, 'cancelledAt');
  if (Date.parse(cancelledAt) < Date.parse(request.requestedAt)) {
    throw new Error('cancelledAt must not be earlier than requestedAt');
  }
  return { ...request, status: 'CANCELLED', cancelledAt };
}

/**
 * Check whether the request has passed the 30-day deadline at time point `at`.
 * Exactly at dueAt is still considered within the deadline. Final requests
 * (COMPLETED or CANCELLED) are never due.
 */
export function isErasureDue(request: ErasureRequest, at: string): boolean {
  if (request.status !== 'REQUESTED') {
    return false;
  }
  requireIso(at, 'at');
  return Date.parse(at) > Date.parse(request.dueAt);
}

export type ErasureFieldAction = 'redact' | 'delete' | 'anonymize';

export interface ErasurePlanItem {
  field: string;
  action: ErasureFieldAction;
  reason: string;
}

export interface ErasurePlan {
  memberId: string;
  scope: 'living-person';
  items: readonly ErasurePlanItem[];
}

/** Facts about data presence on the member; undefined is treated as present (conservative). */
export interface ErasureMemberFacts {
  hasName?: boolean;
  hasPhoto?: boolean;
  hasBirthDate?: boolean;
  hasRelations?: boolean;
}

function present(value: boolean | undefined): boolean {
  return value !== false;
}

/**
 * Redaction plan for a living person asserting the right to erasure.
 * Name and birth date are redacted, the photo is deleted, and relations stay
 * in place as an anonymous graph so that the family structure is not broken
 * while the identity cannot be reconstructed. Pure function, no IO;
 * phase II executes this plan against storage.
 */
export function computeErasurePlan(
  memberId: string,
  facts: ErasureMemberFacts = {},
): ErasurePlan {
  if (!memberId || memberId.trim().length === 0) {
    throw new Error('memberId is required');
  }
  const items: ErasurePlanItem[] = [];
  if (present(facts.hasName)) {
    items.push({
      field: 'name',
      action: 'redact',
      reason: 'direct identifier of a living person',
    });
  }
  if (present(facts.hasPhoto)) {
    items.push({
      field: 'photoUrl',
      action: 'delete',
      reason: 'visual biometrics need not be retained after erasure',
    });
  }
  if (present(facts.hasBirthDate)) {
    items.push({
      field: 'birthDate',
      action: 'redact',
      reason: 'a birth date identifies a living person',
    });
  }
  if (present(facts.hasRelations)) {
    items.push({
      field: 'relations',
      action: 'anonymize',
      reason: 'relations remain as an anonymous graph without identity',
    });
  }
  return { memberId, scope: 'living-person', items };
}
