/**
 * PURE erasure endpoint module for Stemmagraph (S-09b-vi-i).
 * No IO: no database, no Express, no server imports.
 * Provides the action parser, request planner, state summarizer,
 * and cancel decision with consistent error mapping.
 */

import {
  erasureStateFromEvents,
  mapErasureError,
} from './erasure-wiring';
import {
  ERASURE_DUE_DAYS,
  buildErasureRequestEvent,
  buildErasureCancelEvent,
  type ErasureRouteRow,
  type ErasureRouteConflictResponse,
  type ErasureRouteNotFoundResponse,
} from './erasure-routes';

export { ERASURE_DUE_DAYS };

export type ErasureSummaryState = 'none' | 'requested' | 'completed' | 'cancelled';

export interface ErasureSummaryResult {
  state: ErasureSummaryState;
  dueAt: string | null;
}

export type ErasureCancelDecision =
  | { kind: 'ok'; event: ErasureRouteRow }
  | { kind: 'conflict'; response: ErasureRouteConflictResponse }
  | { kind: 'not-found'; response: ErasureRouteNotFoundResponse };

/**
 * Parse the POST erasure request body to detect the cancel action.
 * Returns { action: 'cancel' } when valid, or null.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseErasureAction(body: unknown): { action: 'cancel' } | null {
  if (!isRecord(body)) {
    return null;
  }
  if (body.action === 'cancel') {
    return { action: 'cancel' };
  }
  return null;
}

/**
 * Build a new erasure request plan together with its wrapping ledger event.
 */
export function planErasureRequest(memberId: string, nowIso: string): { event: ErasureRouteRow } {
  const baseEvent = buildErasureRequestEvent(memberId, nowIso);
  const event: ErasureRouteRow = {
    type: baseEvent.type,
    payloadJson: baseEvent.payloadJson,
    createdAt: new Date(nowIso),
  };
  return { event };
}

/**
 * Reconstruct the erasure status summary from a series of ledger events.
 * Produces the state (none, requested, completed, cancelled) and dueAt.
 */
export function summarizeErasure(rows: readonly ErasureRouteRow[]):
  ErasureSummaryResult {
  const state = erasureStateFromEvents(rows);
  if (state === null) {
    return { state: 'none', dueAt: null };
  }
  const lowerStatus = state.status.toLowerCase() as ErasureSummaryState;
  return {
    state: lowerStatus,
    dueAt: state.dueAt,
  };
}

/**
 * Take the cancel decision and build the cancel event when valid, or return
 * the mapped error response (conflict / not-found) using
 * erasureWriteOutcome and mapErasureError.
 */
export function decideErasureCancel(
  rows: readonly ErasureRouteRow[],
  nowIso: string,
): ErasureCancelDecision {
  try {
    const state = erasureStateFromEvents(rows);
    if (state === null) {
      return {
        kind: 'not-found',
        response: { status: 404, code: 'ERASURE_NOT_FOUND' },
      };
    }
    if (state.status !== 'REQUESTED') {
      return {
        kind: 'conflict',
        response: {
          status: 409,
          code: 'ERASURE_CONFLICT',
          message: `cancel rejected: request is already ${state.status}`,
        },
      };
    }
    const cancelEvent = buildErasureCancelEvent(state.memberId, nowIso);
    const event: ErasureRouteRow = {
      type: cancelEvent.type,
      payloadJson: cancelEvent.payloadJson,
      createdAt: new Date(nowIso),
    };
    return { kind: 'ok', event };
  } catch (error) {
    const mapped = mapErasureError(error);
    return {
      kind: 'conflict',
      response: {
        status: 409,
        code: 'ERASURE_CONFLICT',
        message: mapped.message,
      },
    };
  }
}
