import { describe, expect, it } from 'vitest';
import { isErasureDue } from './erasure';
import {
  erasureStateFromEvents,
  mapErasureError,
  requestErasure,
  type ErasureEventRow,
} from './erasure-wiring';

const T0 = '2026-09-16T00:00:00.000Z';
const DUE = '2026-10-16T00:00:00.000Z'; // T0 + 30 hari
const T1 = '2026-09-20T00:00:00.000Z';
const T2 = '2026-10-01T00:00:00.000Z';
const AFTER_DUE = '2026-10-20T00:00:00.000Z';

function requestedRow(memberId = 'm1'): ErasureEventRow {
  return {
    type: 'erasure.requested',
    payloadJson: JSON.stringify({ memberId, requestedAt: T0 }),
  };
}

function completedRow(at: string): ErasureEventRow {
  return {
    type: 'erasure.completed',
    payloadJson: JSON.stringify({ completedAt: at }),
  };
}

function cancelledRow(at: string): ErasureEventRow {
  return {
    type: 'erasure.cancelled',
    payloadJson: JSON.stringify({ cancelledAt: at }),
  };
}

describe('requestErasure', () => {
  it('happy path: status REQUESTED and dueAt exactly 30 days', () => {
    const req = requestErasure('m1', T0);
    expect(req.status).toBe('REQUESTED');
    expect(req.memberId).toBe('m1');
    expect(req.dueAt).toBe(DUE);
  });

  it('an empty memberId is rejected as a validation Error', () => {
    expect(() => requestErasure('   ', T0)).toThrow('memberId is required');
  });

  it('an invalid timestamp is rejected as a validation Error', () => {
    expect(() => requestErasure('m1', 'bukan-iso')).toThrow();
  });
});

describe('erasureStateFromEvents', () => {
  it('an empty array yields null because no request exists yet', () => {
    expect(erasureStateFromEvents([])).toBeNull();
  });

  it('replaying requested alone yields status REQUESTED', () => {
    const state = erasureStateFromEvents([requestedRow()]);
    expect(state).not.toBeNull();
    expect(state?.status).toBe('REQUESTED');
    expect(state?.requestedAt).toBe(T0);
    expect(state?.dueAt).toBe(DUE);
  });

  it('replaying requested then completed yields status COMPLETED', () => {
    const state = erasureStateFromEvents([requestedRow(), completedRow(T1)]);
    expect(state?.status).toBe('COMPLETED');
    expect(state?.completedAt).toBe(T1);
  });

  it('replaying requested then cancelled yields status CANCELLED', () => {
    const state = erasureStateFromEvents([requestedRow(), cancelledRow(T1)]);
    expect(state?.status).toBe('CANCELLED');
    expect(state?.cancelledAt).toBe(T1);
  });

  it('reverse order (completed before requested) is rejected with ErasureError', () => {
    expect(() => erasureStateFromEvents([completedRow(T1), requestedRow()])).toThrowError(
      /no erasure request exists/,
    );
  });

  it('duplicate requested is rejected with ErasureError', () => {
    expect(() => erasureStateFromEvents([requestedRow(), requestedRow()])).toThrowError(/already exists/);
  });

  it('cancel over an already COMPLETED request is rejected with ErasureError', () => {
    const rows = [requestedRow(), completedRow(T1), cancelledRow(T2)];
    expect(() => erasureStateFromEvents(rows)).toThrowError(/cancel rejected/);
  });

  it('payloadJson that is not valid JSON is rejected as a validation Error', () => {
    const rows: ErasureEventRow[] = [{ type: 'erasure.requested', payloadJson: '{not json' }];
    expect(() => erasureStateFromEvents(rows)).toThrowError(/is not valid JSON/);
  });

  it('an unknown event type is rejected as a validation Error', () => {
    const rows: ErasureEventRow[] = [{ type: 'erasure.deleted' as never, payloadJson: '{}' }];
    expect(() => erasureStateFromEvents(rows)).toThrowError(/unknown erasure event type/);
  });

  it('the replayed state is reported due once the deadline has passed', () => {
    const state = erasureStateFromEvents([requestedRow()]);
    expect(state).not.toBeNull();
    expect(isErasureDue(state as NonNullable<typeof state>, AFTER_DUE)).toBe(true);
    expect(isErasureDue(state as NonNullable<typeof state>, DUE)).toBe(false);
  });

  it('a replayed CANCELLED state is never due', () => {
    const state = erasureStateFromEvents([requestedRow(), cancelledRow(T1)]);
    expect(state?.status).toBe('CANCELLED');
    expect(isErasureDue(state as NonNullable<typeof state>, AFTER_DUE)).toBe(false);
  });
});

describe('mapErasureError', () => {
  it('an ErasureError from an invalid transition is mapped to 409 ERASURE_CONFLICT', () => {
    let caught: unknown;
    try {
      erasureStateFromEvents([completedRow(T1)]);
    } catch (error) {
      caught = error;
    }
    const mapped = mapErasureError(caught);
    expect(mapped.status).toBe(409);
    expect(mapped.code).toBe('ERASURE_CONFLICT');
    expect(typeof mapped.message).toBe('string');
  });

  it('a plain validation Error is mapped to 400 ERASURE_VALIDATION', () => {
    const mapped = mapErasureError(new Error('memberId is required'));
    expect(mapped.status).toBe(400);
    expect(mapped.code).toBe('ERASURE_VALIDATION');
    expect(mapped.message).toBe('memberId is required');
  });

  it('a non-Error value is mapped to 500 with a generic message', () => {
    const mapped = mapErasureError('kabut');
    expect(mapped.status).toBe(500);
    expect(mapped.code).toBe('ERASURE_INTERNAL');
    expect(mapped.message).not.toContain('kabut');
  });
});
