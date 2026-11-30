/**
 * Pure wiring module for the phase III erasure flow (S-09b-iii).
 * The bridge between the erasure state machine (S-09b-i) and the endpoint layer:
 * it wraps request creation, replays ledger event rows into the latest erasure
 * status, and maps domain errors into response shapes.
 * No IO: no database, no HTTP, no server imports. The next-phase endpoints
 * only need to call it and handle what mapErasureError returns.
 * No external imports, consistent with the other consent modules.
 */

import {
  cancelErasureRequest,
  completeErasureRequest,
  createErasureRequest,
  ErasureError,
  type ErasureRequest,
} from './erasure';

/** Erasure event types recognized in the ledger. */
export type ErasureEventType = 'erasure.requested' | 'erasure.completed' | 'erasure.cancelled';

/** A single erasure event row in the ledger; payloadJson is already a JSON string. */
export interface ErasureEventRow {
  type: ErasureEventType;
  payloadJson: string;
}

/**
 * Mapped error shape for endpoint responses. An ErasureError means a
 * transition rule violation, hence 409; a validation Error is 400;
 * everything else is 500 as an internal failure marker.
 */
export interface MappedErasureError {
  status: 409 | 400 | 500;
  code: 'ERASURE_CONFLICT' | 'ERASURE_VALIDATION' | 'ERASURE_INTERNAL';
  message: string;
}

/**
 * Create a new erasure request at time point nowIso. A pure
 * passthrough to createErasureRequest, so dueAt is guaranteed to be exactly 30 days
 * per PDP Law 27/2022 and GDPR. An empty input or invalid timestamp
 * is thrown as a plain Error (mapErasureError turns it into 400).
 */
export function requestErasure(memberId: string, nowIso: string): ErasureRequest {
  return createErasureRequest(memberId, nowIso);
}

/**
 * Replay a series of erasure events from the ledger into the latest status.
 * Rows are read in array order; each type is forwarded to a
 * S-09b-i state machine transition so final-status and timestamp rules
 * cannot be violated. A transition violation (completed before requested,
 * duplicate requested, cancel over completed) throws an ErasureError, an invalid payload
 * throws a plain Error, and both can be mapped through mapErasureError.
 * An empty array yields null because no request exists yet.
 */
export function erasureStateFromEvents(rows: readonly ErasureEventRow[]): ErasureRequest | null {
  let state: ErasureRequest | null = null;
  for (const row of rows) {
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(row.payloadJson) as Record<string, unknown>;
    } catch {
      throw new Error(`payloadJson for event ${row.type} is not valid JSON`);
    }
    if (row.type === 'erasure.requested') {
      if (state !== null) {
        throw new ErasureError(
          `requested rejected: request for member ${state.memberId} already exists with status ${state.status}`,
        );
      }
      state = createErasureRequest(
        String(payload.memberId ?? ''),
        String(payload.requestedAt ?? ''),
      );
    } else if (row.type === 'erasure.completed') {
      if (state === null) {
        throw new ErasureError('completed rejected: no erasure request exists for this member');
      }
      state = completeErasureRequest(state, String(payload.completedAt ?? ''));
    } else if (row.type === 'erasure.cancelled') {
      if (state === null) {
        throw new ErasureError('cancelled rejected: no erasure request exists for this member');
      }
      state = cancelErasureRequest(state, String(payload.cancelledAt ?? ''));
    } else {
      throw new Error(`unknown erasure event type: ${String(row.type)}`);
    }
  }
  return state;
}

/**
 * Map any error from the erasure flow into an endpoint response shape.
 * ErasureError is a transition violation (409), a plain Error is an
 * input validation failure (400), and a non-Error value is an unexpected
 * condition (500) with a generic message so internal details do not
 * leak to the caller.
 */
export function mapErasureError(error: unknown): MappedErasureError {
  if (error instanceof ErasureError) {
    return { status: 409, code: 'ERASURE_CONFLICT', message: error.message };
  }
  if (error instanceof Error) {
    return { status: 400, code: 'ERASURE_VALIDATION', message: error.message };
  }
  return { status: 500, code: 'ERASURE_INTERNAL', message: 'internal error in the erasure flow' };
}
