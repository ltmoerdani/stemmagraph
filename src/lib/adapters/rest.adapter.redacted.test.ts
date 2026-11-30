/**
 * v261-ii phase ii relationship privacy: redaction guard at the adapter layer.
 *
 * v261-ii contract: at least 12 cases. Focus: the name-only payload (6 fields)
 * from the v261-i read path is recognized by the isNameOnlyMember guard, a
 * full payload stays intact, undefined optional fields do not crash, hidden
 * stays null, and mixed input is safe. The module under test is pure, with
 * ZERO network mocks.
 */

import { describe, it, expect } from 'vitest';
import {
  isNameOnlyMember,
  type RedactedMemberPayload,
} from '../../types/redacted';
import type { FamilyMemberRecord } from './types';

function fullRecord(overrides: Partial<FamilyMemberRecord> = {}): FamilyMemberRecord {
  return {
    id: 'm-full',
    treeId: 't1',
    name: 'Budi Santoso',
    birthDate: '1990-01-01',
    gender: 'male',
    isAlive: true,
    generation: 2,
    maritalStatus: 'single',
    ...overrides,
  };
}

function nameOnly(overrides: Partial<Record<string, unknown>> = {}): RedactedMemberPayload {
  return {
    id: 'm-name',
    treeId: 't1',
    name: 'Siti (terbatas)',
    isAlive: true,
    generation: 2,
    gender: null,
    ...overrides,
  } as RedactedMemberPayload;
}

describe('isNameOnlyMember guard (v261-ii)', () => {
  it('case 1: a full payload is NOT recognized as name-only', () => {
    expect(isNameOnlyMember(fullRecord())).toBe(false);
  });

  it('case 2: a 6-field name-only payload is recognized by the guard', () => {
    const p = nameOnly();
    expect(isNameOnlyMember(p)).toBe(true);
  });

  it('case 3: null is rejected by the guard without crashing', () => {
    expect(isNameOnlyMember(null as unknown as RedactedMemberPayload)).toBe(false);
  });

  it('case 4: undefined is rejected by the guard without crashing', () => {
    expect(isNameOnlyMember(undefined as unknown as RedactedMemberPayload)).toBe(false);
  });

  it('case 5: birthDate present even as null => not name-only (key exists)', () => {
    const p = nameOnly({ birthDate: null });
    expect(isNameOnlyMember(p)).toBe(false);
  });

  it('case 6: empty-string birthDate => not name-only (present)', () => {
    const p = nameOnly({ birthDate: '' });
    expect(isNameOnlyMember(p)).toBe(false);
  });

  it('case 7: generation key absent => not name-only', () => {
    const p = nameOnly();
    // Remove the key by widening to unknown: the redacted payload has no
    // index signature, and this test specifically targets a missing key.
    delete (p as unknown as Record<string, unknown>).generation;
    expect(isNameOnlyMember(p)).toBe(false);
  });

  it('case 8: gender key absent => not name-only', () => {
    const p = nameOnly();
    delete (p as unknown as Record<string, unknown>).gender;
    expect(isNameOnlyMember(p)).toBe(false);
  });

  it('case 9: undefined optional fields on a full record never crash', () => {
    const r = fullRecord({ nickname: undefined, photoUrl: undefined, email: undefined });
    expect(isNameOnlyMember(r)).toBe(false);
    expect(r.nickname).toBeUndefined();
  });

  it('case 10: name-only with a null generation is still recognized', () => {
    const p = nameOnly({ generation: null });
    expect(isNameOnlyMember(p)).toBe(true);
  });

  it('case 11: name-only with a non-string gender (number) => the guard still reads it as name-only when the key structure matches', () => {
    const p = nameOnly({ gender: 7 });
    expect(isNameOnlyMember(p)).toBe(true);
  });

  it('case 12: non-boolean isAlive => not name-only', () => {
    const p = nameOnly({ isAlive: 'yes' });
    expect(isNameOnlyMember(p)).toBe(false);
  });

  it('case 13: non-string id => not name-only', () => {
    const p = nameOnly({ id: 42 });
    expect(isNameOnlyMember(p)).toBe(false);
  });

  it('case 14: a mixed list of full + name-only entries is split consistently by the guard', () => {
    const list = [fullRecord(), nameOnly(), fullRecord({ id: 'm-full-2' })];
    const flags = list.map(isNameOnlyMember);
    expect(flags).toEqual([false, true, false]);
  });
});
