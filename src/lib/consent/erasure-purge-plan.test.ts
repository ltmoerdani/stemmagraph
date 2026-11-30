/**
 * Tests for the pure purge-plan executor module, erasure phase I (STG v122-i).
 * Covers plan construction, redaction application, due-date checks, and
 * the COMPLETED transition gate, all without IO.
 */

import { describe, expect, it } from 'vitest';

import { ErasureError } from './erasure';
import {
  ERASURE_PURGE_FIELDS,
  applyErasurePurgePlan,
  assertErasurePurgeAllowed,
  buildErasurePurgePlan,
  isErasurePurgeDue,
  type ErasurePurgePlan,
} from './erasure-purge-plan';

const MEMBER_ID = 'fm-001';
const REQUESTED_AT = '2026-08-01T00:00:00.000Z';
const COMPLETED_AT = '2026-08-10T00:00:00.000Z';
const DUE_AT = '2026-08-31T00:00:00.000Z'; // requestedAt + 30 days

function sampleMember(): Record<string, unknown> {
  return {
    id: 7,
    familyTreeId: 2,
    name: 'Sartono',
    birthDate: '1954-03-12',
    gender: 'MALE',
    isAlive: true,
    privacyStatus: 'ERASED',
    email: 'sartono@example.com',
    phone: '+628123456789',
    photoUrl: 'https://cdn.example.com/sartono.jpg',
    currentLocation: 'Yogyakarta',
    notes: 'Kakek dari ayah',
  };
}

function samplePlan(): ErasurePurgePlan {
  return buildErasurePurgePlan({ memberId: MEMBER_ID, completedAt: COMPLETED_AT, dueAt: DUE_AT });
}

describe('buildErasurePurgePlan', () => {
  it('produces exactly the 5 PII fields in fixed order', () => {
    const plan = samplePlan();
    expect(plan.fields).toEqual(['email', 'phone', 'photoUrl', 'currentLocation', 'notes']);
    expect(plan.fields).toHaveLength(5);
  });

  it('plan fields are identical to the purge target constant', () => {
    expect(samplePlan().fields).toEqual([...ERASURE_PURGE_FIELDS]);
  });

  it('stores memberId, completedAt, and dueAt as-is', () => {
    expect(samplePlan()).toMatchObject({
      memberId: MEMBER_ID,
      completedAt: COMPLETED_AT,
      dueAt: DUE_AT,
    });
  });

  it('rejects an empty memberId with a plain Error', () => {
    expect(() =>
      buildErasurePurgePlan({ memberId: '  ', completedAt: COMPLETED_AT, dueAt: DUE_AT }),
    ).toThrow(Error);
  });

  it('rejects a non-ISO completedAt with a plain Error', () => {
    expect(() =>
      buildErasurePurgePlan({ memberId: MEMBER_ID, completedAt: 'bukan-iso', dueAt: DUE_AT }),
    ).toThrow(Error);
  });

  it('rejects a non-ISO dueAt with a plain Error', () => {
    expect(() =>
      buildErasurePurgePlan({ memberId: MEMBER_ID, completedAt: COMPLETED_AT, dueAt: '' }),
    ).toThrow(Error);
  });
});

describe('applyErasurePurgePlan', () => {
  it('returns a new copy and does not mutate the original object', () => {
    const member = sampleMember();
    const result = applyErasurePurgePlan(member, samplePlan());
    expect(result).not.toBe(member);
    expect(member.email).toBe('sartono@example.com');
    expect(member.phone).toBe('+628123456789');
    expect(member.notes).toBe('Kakek dari ayah');
  });

  it('nulls the 5 target fields and leaves the other fields intact', () => {
    const result = applyErasurePurgePlan(sampleMember(), samplePlan()) as Record<string, unknown>;
    expect(result.email).toBeNull();
    expect(result.phone).toBeNull();
    expect(result.photoUrl).toBeNull();
    expect(result.currentLocation).toBeNull();
    expect(result.notes).toBeNull();
    expect(result.name).toBe('Sartono');
    expect(result.birthDate).toBe('1954-03-12');
    expect(result.gender).toBe('MALE');
    expect(result.isAlive).toBe(true);
    expect(result.privacyStatus).toBe('ERASED');
    expect(result.id).toBe(7);
  });

  it('rejects a plan with a field outside the purge target list', () => {
    const badPlan: ErasurePurgePlan = { ...samplePlan(), fields: ['name'] };
    expect(() => applyErasurePurgePlan(sampleMember(), badPlan)).toThrow(Error);
  });

  it('rejects a plan with no fields at all', () => {
    const emptyPlan: ErasurePurgePlan = { ...samplePlan(), fields: [] };
    expect(() => applyErasurePurgePlan(sampleMember(), emptyPlan)).toThrow(Error);
  });
});

describe('isErasurePurgeDue', () => {
  it('treats exactly dueAt as due (boundary)', () => {
    expect(isErasurePurgeDue(DUE_AT, DUE_AT)).toBe(true);
  });

  it('not yet due before dueAt', () => {
    expect(isErasurePurgeDue(DUE_AT, '2026-08-30T23:59:59.000Z')).toBe(false);
  });

  it('due once dueAt has passed', () => {
    expect(isErasurePurgeDue(DUE_AT, '2026-09-01T00:00:00.000Z')).toBe(true);
  });

  it('rejects broken timestamps with a plain Error', () => {
    expect(() => isErasurePurgeDue('xx', DUE_AT)).toThrow(Error);
    expect(() => isErasurePurgeDue(DUE_AT, 'xx')).toThrow(Error);
  });
});

describe('assertErasurePurgeAllowed', () => {
  it('accepts when completedAt is not earlier than requestedAt even if dueAt has not passed', () => {
    expect(() =>
      assertErasurePurgeAllowed({ requestedAt: REQUESTED_AT, completedAt: COMPLETED_AT, dueAt: DUE_AT }),
    ).not.toThrow();
  });

  it('accepts once dueAt has passed', () => {
    expect(() =>
      assertErasurePurgeAllowed({
        requestedAt: REQUESTED_AT,
        completedAt: '2026-09-05T00:00:00.000Z',
        dueAt: DUE_AT,
      }),
    ).not.toThrow();
  });

  it('rejects an illegal transition with ErasureError', () => {
    expect(() =>
      assertErasurePurgeAllowed({
        requestedAt: COMPLETED_AT,
        completedAt: REQUESTED_AT,
        dueAt: DUE_AT,
      }),
    ).toThrow(ErasureError);
  });

  it('rejects broken timestamps with a plain Error, not an ErasureError', () => {
    const call = () =>
      assertErasurePurgeAllowed({ requestedAt: 'salah', completedAt: COMPLETED_AT, dueAt: DUE_AT });
    expect(call).toThrow(Error);
    expect(call).not.toThrow(ErasureError);
  });
});
