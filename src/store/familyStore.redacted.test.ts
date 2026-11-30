/**
 * v261-ii phase ii relationship privacy: safe redaction payload hydration.
 *
 * v261-ii contract: at least 12 cases. hydrateMembers must accept a mix of
 * full and name-only payloads; name-only entries are hydrated into a
 * render-safe shape (empty birthDate string, gender fallback other,
 * maritalStatus single); full entries keep unchanged behavior (regression).
 *
 * hydrateMembers is exported for test needs.
 */

import { describe, it, expect } from 'vitest';
import { hydrateMembers } from './familyStore';
import type { FamilyMemberRecord, MemberRelationship } from '../lib/adapters';

describe('hydrateMembers redaction (v261-ii)', () => {
  const TREE_ID = 't1';

  function full(overrides: Partial<FamilyMemberRecord> = {}): FamilyMemberRecord {
    return {
      id: 'm1',
      treeId: TREE_ID,
      name: 'Budi',
      birthDate: '1990-01-01',
      gender: 'male',
      isAlive: true,
      generation: 2,
      maritalStatus: 'single',
      ...overrides,
    } as FamilyMemberRecord;
  }

  function nameOnly(overrides: Record<string, unknown> = {}): FamilyMemberRecord {
    return {
      id: 'm2',
      treeId: TREE_ID,
      name: 'Siti',
      isAlive: true,
      generation: 2,
      gender: null,
      ...overrides,
    } as unknown as FamilyMemberRecord;
  }

  it('case 1: full entry intact with no change (regression)', () => {
    const out = hydrateMembers([full()], []);
    expect(out).toHaveLength(1);
    expect(out[0].birthDate).toBe('1990-01-01');
    expect(out[0].gender).toBe('male');
    expect(out[0].maritalStatus).toBe('single');
  });

  it('case 2: name-only entry hydrates safely with an empty birthDate string', () => {
    const out = hydrateMembers([nameOnly()], []);
    expect(out[0].birthDate).toBe('');
  });

  it('case 3: null gender falls back to other', () => {
    const out = hydrateMembers([nameOnly()], []);
    expect(out[0].gender).toBe('other');
  });

  it('case 4: undefined maritalStatus falls back to single', () => {
    const out = hydrateMembers([nameOnly()], []);
    expect(out[0].maritalStatus).toBe('single');
  });

  it('case 5: null generation hydrates to 0, safe to render', () => {
    const out = hydrateMembers([nameOnly({ generation: null })], []);
    expect(out[0].generation).toBe(0);
  });

  it('case 6: name and isAlive stay exact on name-only', () => {
    const out = hydrateMembers([nameOnly({ name: 'Dewi Rahayu', isAlive: false })], []);
    expect(out[0].name).toBe('Dewi Rahayu');
    expect(out[0].isAlive).toBe(false);
  });

  it('case 7: full + name-only mix has the expected row count', () => {
    const out = hydrateMembers([full(), nameOnly()], []);
    expect(out).toHaveLength(2);
  });

  it('case 8: spouse relationship across full and name-only', () => {
    const rels: MemberRelationship[] = [
      { id: 'r1', treeId: TREE_ID, memberId: 'm1', relatedId: 'm2', type: 'spouse' },
    ];
    const out = hydrateMembers([full(), nameOnly()], rels);
    expect(out[0].spouseIds).toEqual(['m2']);
    expect(out[1].spouseIds).toEqual(['m1']);
  });

  it('case 9: parent relationship with name-only as the child', () => {
    const rels: MemberRelationship[] = [
      { id: 'r1', treeId: TREE_ID, memberId: 'm2', relatedId: 'm1', type: 'parent' },
    ];
    const out = hydrateMembers([full(), nameOnly()], rels);
    expect(out[0].parentIds).toEqual(['m2']);
    expect(out[1].childrenIds).toEqual(['m1']);
  });

  it('case 10: name-only sibling relationship (existing one-way semantics: memberId side)', () => {
    const rels: MemberRelationship[] = [
      { id: 'r1', treeId: TREE_ID, memberId: 'm2', relatedId: 'm1', type: 'sibling' },
    ];
    const out = hydrateMembers([full(), nameOnly()], rels);
    expect(out[1].siblingIds).toEqual(['m1']);
    expect(out[0].siblingIds).toBeUndefined();
  });

  it('case 11: full record with duplicate spouse rels dedups in order', () => {
    const rels: MemberRelationship[] = [
      { id: 'r1', treeId: TREE_ID, memberId: 'm1', relatedId: 'm2', type: 'spouse' },
      { id: 'r2', treeId: TREE_ID, memberId: 'm2', relatedId: 'm1', type: 'spouse' },
    ];
    const out = hydrateMembers([full(), nameOnly()], rels);
    expect(out[0].spouseIds).toEqual(['m2']);
    expect(out[1].spouseIds).toEqual(['m1']);
  });

  it('case 12: name-only privacyStatus does not crash on hydrate', () => {
    const out = hydrateMembers([nameOnly({ privacyStatus: 'private' })], []);
    expect(out[0].name).toBe('Siti');
  });

  it('case 13: two-way sibling relationship on both name-only sides', () => {
    const rels: MemberRelationship[] = [
      { id: 'r1', treeId: TREE_ID, memberId: 'm1', relatedId: 'm2', type: 'sibling' },
      { id: 'r2', treeId: TREE_ID, memberId: 'm2', relatedId: 'm1', type: 'sibling' },
    ];
    const out = hydrateMembers([full(), nameOnly()], rels);
    expect(out[0].siblingIds).toEqual(['m2']);
    expect(out[1].siblingIds).toEqual(['m1']);
  });

  it('case 14: long name and unicode characters stay safe', () => {
    const out = hydrateMembers([nameOnly({ name: 'Ö Üñíçødé Yang Panjang' })], []);
    expect(out[0].name).toBe('Ö Üñíçødé Yang Panjang');
  });
});
