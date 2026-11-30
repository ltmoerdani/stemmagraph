import { describe, expect, it } from 'vitest';
import {
  ERASURE_DEADLINE_DAYS,
  ErasureError,
  assertErasureDeadline,
  cancelErasureRequest,
  completeErasureRequest,
  computeErasurePlan,
  createErasureRequest,
  isErasureDue,
  type ErasureRequest,
} from './erasure';

const T0 = '2026-09-16T00:00:00.000Z';
const DUE = '2026-10-16T00:00:00.000Z'; // T0 + 30 days
const T1 = '2026-09-20T00:00:00.000Z';
const T2 = '2026-10-01T00:00:00.000Z';

function requested(): ErasureRequest {
  return createErasureRequest('m1', T0);
}

describe('createErasureRequest', () => {
  it('happy path: status REQUESTED and dueAt exactly 30 days', () => {
    const req = requested();
    expect(req.status).toBe('REQUESTED');
    expect(req.memberId).toBe('m1');
    expect(req.requestedAt).toBe(T0);
    expect(req.dueAt).toBe(DUE);
    expect(req.completedAt).toBeUndefined();
    expect(req.cancelledAt).toBeUndefined();
  });

  it('the 30-day deadline constant matches the regulation', () => {
    expect(ERASURE_DEADLINE_DAYS).toBe(30);
  });

  it('an empty memberId is rejected', () => {
    expect(() => createErasureRequest('', T0)).toThrow(/memberId/);
    expect(() => createErasureRequest('   ', T0)).toThrow(/memberId/);
  });

  it('requestedAt that is not ISO 8601 is rejected', () => {
    expect(() => createErasureRequest('m1', 'bukan-tanggal')).toThrow(/requestedAt/);
  });

  it('the exact 30-day boundary is accepted, 30 days plus 1 ms is rejected', () => {
    expect(() => assertErasureDeadline(T0, DUE)).not.toThrow();
    const late = new Date(Date.parse(DUE) + 1).toISOString();
    expect(() => assertErasureDeadline(T0, late)).toThrow(ErasureError);
  });
});

describe('state machine transitions', () => {
  it('complete from REQUESTED yields COMPLETED with completedAt', () => {
    const done = completeErasureRequest(requested(), T1);
    expect(done.status).toBe('COMPLETED');
    expect(done.completedAt).toBe(T1);
    expect(done.cancelledAt).toBeUndefined();
  });

  it('cancel from REQUESTED yields CANCELLED with cancelledAt', () => {
    const cancelled = cancelErasureRequest(requested(), T1);
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.cancelledAt).toBe(T1);
  });

  it('complete after complete is rejected (illegal transition)', () => {
    const done = completeErasureRequest(requested(), T1);
    expect(() => completeErasureRequest(done, T2)).toThrow(ErasureError);
  });

  it('cancel after complete fails with ErasureError', () => {
    const done = completeErasureRequest(requested(), T1);
    expect(() => cancelErasureRequest(done, T2)).toThrow(ErasureError);
  });

  it('complete after cancel is rejected (final status)', () => {
    const cancelled = cancelErasureRequest(requested(), T1);
    expect(() => completeErasureRequest(cancelled, T2)).toThrow(ErasureError);
  });

  it('completedAt earlier than requestedAt is rejected', () => {
    expect(() => completeErasureRequest(requested(), '2026-09-15T00:00:00.000Z')).toThrow(
      /completedAt/,
    );
  });

  it('immutable request: the original does not change after complete', () => {
    const original = requested();
    completeErasureRequest(original, T1);
    expect(original.status).toBe('REQUESTED');
  });
});

describe('isErasureDue', () => {
  it('not due before the deadline', () => {
    expect(isErasureDue(requested(), T1)).toBe(false);
  });

  it('exactly at dueAt is still within the deadline (boundary)', () => {
    expect(isErasureDue(requested(), DUE)).toBe(false);
  });

  it('past dueAt it becomes due', () => {
    const after = new Date(Date.parse(DUE) + 1).toISOString();
    expect(isErasureDue(requested(), after)).toBe(true);
  });

  it('COMPLETED or CANCELLED requests are never due', () => {
    const after = new Date(Date.parse(DUE) + 1).toISOString();
    const done = completeErasureRequest(requested(), T1);
    const cancelled = cancelErasureRequest(requested(), T1);
    expect(isErasureDue(done, after)).toBe(false);
    expect(isErasureDue(cancelled, after)).toBe(false);
  });
});

describe('replay of several requests', () => {
  it('long sequence: request, cancel, re-request, complete', () => {
    const first = createErasureRequest('m1', T0);
    const cancelled = cancelErasureRequest(first, T1);
    expect(cancelled.status).toBe('CANCELLED');

    const second = createErasureRequest('m1', T2);
    expect(second.status).toBe('REQUESTED');
    const done = completeErasureRequest(second, DUE);
    expect(done.status).toBe('COMPLETED');
    expect(done.completedAt).toBe(DUE);
    // the first request stays CANCELLED and is not contaminated
    expect(cancelled.status).toBe('CANCELLED');
    expect(done.requestedAt).toBe(T2);
  });

  it('replays of two different members are independent of each other', () => {
    const a = createErasureRequest('a', T0);
    const b = createErasureRequest('b', T1);
    const bDone = completeErasureRequest(b, T2);
    expect(a.status).toBe('REQUESTED');
    expect(bDone.status).toBe('COMPLETED');
    expect(isErasureDue(a, T2)).toBe(false);
  });
});

describe('computeErasurePlan', () => {
  it('full plan: name and date redacted, photo deleted, relations anonymous', () => {
    const plan = computeErasurePlan('m1', {
      hasName: true,
      hasPhoto: true,
      hasBirthDate: true,
      hasRelations: true,
    });
    expect(plan.scope).toBe('living-person');
    expect(plan.items).toHaveLength(4);
    const byField = new Map(plan.items.map((item) => [item.field, item.action]));
    expect(byField.get('name')).toBe('redact');
    expect(byField.get('birthDate')).toBe('redact');
    expect(byField.get('photoUrl')).toBe('delete');
    expect(byField.get('relations')).toBe('anonymize');
  });

  it('without facts, the conservative plan covers all fields', () => {
    const plan = computeErasurePlan('m1');
    expect(plan.items).toHaveLength(4);
  });

  it('explicitly empty facts remove items from the plan', () => {
    const plan = computeErasurePlan('m1', {
      hasName: false,
      hasPhoto: false,
      hasBirthDate: false,
      hasRelations: false,
    });
    expect(plan.items).toHaveLength(0);
  });

  it('an empty memberId is rejected', () => {
    expect(() => computeErasurePlan('')).toThrow(/memberId/);
  });
});
