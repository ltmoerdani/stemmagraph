/**
 * Pure route-contract module for erasure in Stemmagraph (S-09b-iv-i).
 * No IO: no database, no HTTP, no server imports.
 * Imports only from neighbouring consent modules (erasure and erasure-wiring).
 */

import {
  erasureStateFromEvents,
  mapErasureError,
  type ErasureEventRow,
  type MappedErasureError,
} from './erasure-wiring';
import {
  ERASURE_DEADLINE_DAYS,
  createErasureRequest,
  type ErasureRequest,
} from './erasure';

/** GDPR Art 12 one month; the ICO 28-day option is more conservative. */
export const ERASURE_DUE_DAYS = ERASURE_DEADLINE_DAYS;

export interface ErasureRouteRow {
  type: ErasureEventRow['type'];
  payloadJson: string;
  createdAt: Date;
}

export interface ErasureRouteSuccessResponse {
  status: 200 | 201;
  request: ErasureRequest;
}

export interface ErasureRouteNotFoundResponse {
  status: 404;
  code: 'ERASURE_NOT_FOUND';
}

export type ErasureRouteGetResponse =
  | ErasureRouteSuccessResponse
  | ErasureRouteNotFoundResponse
  | ErasureRouteConflictResponse;

export interface ErasureRouteConflictResponse {
  status: 409;
  code: 'ERASURE_CONFLICT';
  message: string;
}

export type ErasureRouteWriteResponse =
  | ErasureRouteSuccessResponse
  | ErasureRouteConflictResponse;

function toWiringRows(rows: readonly ErasureRouteRow[]): ErasureEventRow[] {
  return rows.map((row) => ({ type: row.type, payloadJson: row.payloadJson }));
}

/**
 * A new erasure.requested event: valid JSON payloadJson containing memberId,
 * requestedAt, and dueAt exactly now + 30 days (ISO).
 */
export function buildErasureRequestEvent(memberId: string, nowIso: string): ErasureEventRow {
  const request = createErasureRequest(memberId, nowIso);
  return {
    type: 'erasure.requested',
    payloadJson: JSON.stringify({
      memberId: request.memberId,
      requestedAt: request.requestedAt,
      dueAt: request.dueAt,
    }),
  };
}

/**
 * An erasure.cancelled event: valid JSON payloadJson containing memberId and
 * cancelledAt per the cancellation time point.
 */
export function buildErasureCancelEvent(memberId: string, nowIso: string): ErasureEventRow {
  return {
    type: 'erasure.cancelled',
    payloadJson: JSON.stringify({
      memberId,
      cancelledAt: nowIso,
    }),
  };
}

/**
 * GET erasure response: replays rows in order through erasureStateFromEvents.
 * An existing state means 200 with the reconstructed request, nothing means
 * 404 ERASURE_NOT_FOUND, and rows that violate replay rules are mapped to
 * 409 ERASURE_CONFLICT through mapErasureError.
 */
export function erasureGetResponse(rows: readonly ErasureRouteRow[]): ErasureRouteGetResponse {
  try {
    const state = erasureStateFromEvents(toWiringRows(rows));
    if (state === null) {
      return { status: 404, code: 'ERASURE_NOT_FOUND' };
    }
    return { status: 200, request: state };
  } catch (error) {
    const mapped = mapErasureError(error);
    return { status: 409, code: 'ERASURE_CONFLICT', message: mapped.message };
  }
}

/**
 * Result of an erasure write endpoint. rows already contain the new event
 * appended by the caller (buildErasureRequestEvent or
 * buildErasureCancelEvent), then the state is replayed first. An invalid
 * transition (duplicate requested, cancel without request, cancel over COMPLETED)
 * makes the replay fail and is mapped to 409 ERASURE_CONFLICT consistently
 * with mapErasureError. A new request is valid when the previous state is empty, so
 * the replay result is REQUESTED (201); a cancel is valid when REQUESTED,
 * so the replay result is CANCELLED (200).
 */
export function erasureWriteOutcome(
  rows: readonly ErasureRouteRow[],
  action: 'request' | 'cancel',
): ErasureRouteWriteResponse {
  let state: ErasureRequest | null;
  try {
    state = erasureStateFromEvents(toWiringRows(rows));
  } catch (error) {
    const mapped: MappedErasureError = mapErasureError(error);
    return { status: 409, code: 'ERASURE_CONFLICT', message: mapped.message };
  }

  if (action === 'request') {
    if (state === null || state.status !== 'REQUESTED') {
      return {
        status: 409,
        code: 'ERASURE_CONFLICT',
        message: 'request rejected: it did not produce a new erasure request',
      };
    }
    return { status: 201, request: state };
  }

  if (state === null) {
    return {
      status: 409,
      code: 'ERASURE_CONFLICT',
      message: 'cancel rejected: no erasure request exists for this member',
    };
  }
  if (state.status !== 'CANCELLED') {
    return {
      status: 409,
      code: 'ERASURE_CONFLICT',
      message: `cancel rejected: request for member ${state.memberId} is already ${state.status}`,
    };
  }
  return { status: 200, request: state };
}
