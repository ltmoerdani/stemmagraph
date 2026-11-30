/**
 * Adapter payload regression: marga & haulOverrideDate must actually reach the
 * adapter.
 *
 * UnifiedMemberModal collects marga and haulOverrideDate, but
 * addMember/updateMember/addMemberWithRelationship built the payload from an
 * explicit field list that did not include either, so their values were lost
 * before createMember/updateMember. This test pins the contract: fields sent
 * by the modal are visible in the adapter payload, the "no active tree" guard
 * still throws a real error, generation recomputation still happens, and
 * hydrateMembers maps both columns back from the adapter record.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { FamilyMember } from '../types/family';
import type { FamilyMemberRecord } from '../lib/adapters';

const mocks = vi.hoisted(() => ({
  createMember: vi.fn(),
  updateMember: vi.fn(),
  deleteMember: vi.fn(),
  listMembers: vi.fn(),
  listRelationships: vi.fn(),
  createRelationship: vi.fn(),
}));

vi.mock('../lib/adapters', () => ({
  getAdapter: () => mocks,
}));

import { hydrateMembers, useFamilyStore } from './familyStore';

function payloadOf(fn: { mock: { calls: unknown[][] } }): Record<string, unknown> {
  const call = fn.mock.calls[0] as unknown as [string, Record<string, unknown>];
  return call[1];
}

function member(overrides: Record<string, unknown> = {}): FamilyMember {
  return {
    id: 'm-1',
    name: 'Opung Sitompul',
    gender: 'male',
    birthDate: '1950-01-01',
    isAlive: false,
    generation: 2,
    maritalStatus: 'single',
    ...overrides,
  } as unknown as FamilyMember;
}

function record(overrides: Record<string, unknown> = {}): FamilyMemberRecord {
  return {
    id: 'm-1',
    treeId: 'tree-1',
    name: 'Opung Sitompul',
    gender: 'male',
    birthDate: '1950-01-01',
    isAlive: false,
    generation: 2,
    maritalStatus: 'single',
    ...overrides,
  } as unknown as FamilyMemberRecord;
}

beforeEach(() => {
  for (const fn of Object.values(mocks)) fn.mockReset();
  mocks.createMember.mockResolvedValue(record());
  mocks.updateMember.mockResolvedValue(record());
  mocks.listMembers.mockResolvedValue([]);
  mocks.listRelationships.mockResolvedValue([]);
  mocks.createRelationship.mockResolvedValue({});
  useFamilyStore.setState({
    members: [],
    records: [],
    relationships: [],
    currentFamilyTreeId: 'tree-1',
    hasUnsavedChanges: false,
  });
});

describe('addMember: modal fields are forwarded to the adapter', () => {
  it('forwards marga and haulOverrideDate to adapter.createMember', async () => {
    await useFamilyStore.getState().addMember(member({ marga: 'Simanjuntak', haulOverrideDate: '2026-11-15' }));

    const call = mocks.createMember.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(call[0]).toBe('tree-1');
    expect(call[1]['marga']).toBe('Simanjuntak');
    expect(call[1]['haulOverrideDate']).toBe('2026-11-15');
  });

  it('living member without haul: marga is still included, haulOverrideDate is undefined', async () => {
    await useFamilyStore.getState().addMember(member({ marga: 'Sitompul', isAlive: true, deathDate: undefined }));

    const payload = payloadOf(mocks.createMember);
    expect(payload['marga']).toBe('Sitompul');
    expect(payload['haulOverrideDate']).toBeUndefined();
  });

  it('without an active tree it still throws and does not call the adapter', async () => {
    useFamilyStore.setState({ currentFamilyTreeId: null });

    await expect(useFamilyStore.getState().addMember(member({ marga: 'Sitompul' }))).rejects.toThrow(
      /No active family tree/,
    );
    expect(mocks.createMember).not.toHaveBeenCalled();
  });
});

describe('addMemberWithRelationship: modal fields are forwarded to the adapter', () => {
  it('forwards marga and haulOverrideDate and still recomputes generation', async () => {
    useFamilyStore.setState({ members: [member({ id: 'target-1', generation: 2 })] });

    await useFamilyStore.getState().addMemberWithRelationship(
      member({ marga: 'Simanjuntak', haulOverrideDate: '2026-11-15' }),
      'father',
      'target-1',
    );

    const payload = payloadOf(mocks.createMember);
    expect(payload['marga']).toBe('Simanjuntak');
    expect(payload['haulOverrideDate']).toBe('2026-11-15');
    // 'father' = one generation above the target (2 - 1).
    expect(payload['generation']).toBe(1);
    expect(mocks.createRelationship).toHaveBeenCalledWith('tree-1', 'm-1', 'target-1', 'parent');
  });
});

describe('updateMember: modal fields are forwarded to the adapter', () => {
  it('forwards marga and haulOverrideDate to adapter.updateMember', async () => {
    await useFamilyStore
      .getState()
      .updateMember('m-1', { name: 'Opung Sitompul', marga: 'Sitompul', haulOverrideDate: '2027-11-14' });

    const call = mocks.updateMember.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(call[0]).toBe('m-1');
    expect(call[1]['marga']).toBe('Sitompul');
    expect(call[1]['haulOverrideDate']).toBe('2027-11-14');
  });

  it('a haulOverrideDate key set to undefined is sent as null so the override is removed', async () => {
    await useFamilyStore.getState().updateMember('m-1', { name: 'Opung Sitompul', haulOverrideDate: undefined });

    const payload = payloadOf(mocks.updateMember);
    expect(payload['haulOverrideDate']).toBeNull();
  });

  it('without a haulOverrideDate key the column is untouched (undefined)', async () => {
    await useFamilyStore.getState().updateMember('m-1', { name: 'Opung Sitompul' });

    const payload = payloadOf(mocks.updateMember);
    expect(payload['haulOverrideDate']).toBeUndefined();
  });
});

describe('hydrateMembers: marga & haulOverrideDate read back', () => {
  it('maps marga and haulOverrideDate from the adapter record', () => {
    const out = hydrateMembers([record({ marga: 'Simanjuntak', haulOverrideDate: '2026-11-15' })], []);

    expect(out[0].marga).toBe('Simanjuntak');
    expect(out[0].haulOverrideDate).toBe('2026-11-15');
  });

  it('a record without either column stays safe (undefined)', () => {
    const out = hydrateMembers([record()], []);

    expect(out[0].marga).toBeUndefined();
    expect(out[0].haulOverrideDate).toBeUndefined();
  });

  it('a name-only payload hides marga and the haul override', () => {
    const nameOnly = {
      id: 'm-2',
      treeId: 'tree-1',
      name: 'Siti',
      isAlive: true,
      generation: 2,
      gender: null,
      marga: 'Sitompul',
      haulOverrideDate: '2026-11-15',
    };
    const out = hydrateMembers([nameOnly as unknown as FamilyMemberRecord], []);

    expect(out[0].marga).toBeUndefined();
    expect(out[0].haulOverrideDate).toBeUndefined();
  });
});

// ─── BUG 1: relationships from canvas line dragging ────────────────────
// onConnect used to write an edge to local React Flow state only; the
// relationship never reached the adapter. The addRelationship action is the
// only official way to write a relationship created by dragging.

describe('addRelationship: canvas lines are written to the adapter (BUG 1)', () => {
  it('without an active tree it throws and does not call the adapter', async () => {
    useFamilyStore.setState({ currentFamilyTreeId: null });

    await expect(
      useFamilyStore.getState().addRelationship('m-1', 'm-2', 'parent'),
    ).rejects.toThrow(/No active family tree/);

    expect(mocks.createRelationship).not.toHaveBeenCalled();
    expect(mocks.listMembers).not.toHaveBeenCalled();
  });

  it('calls createRelationship with the treeId and the correct relationship direction', async () => {
    await useFamilyStore.getState().addRelationship('m-1', 'm-2', 'parent');

    expect(mocks.createRelationship).toHaveBeenCalledTimes(1);
    expect(mocks.createRelationship).toHaveBeenCalledWith('tree-1', 'm-1', 'm-2', 'parent');
  });

  it('re-fetches members so canonical edges are built from server data', async () => {
    mocks.createRelationship.mockResolvedValue({
      id: 'rel-1',
      treeId: 'tree-1',
      memberId: 'm-1',
      relatedId: 'm-2',
      type: 'parent',
    });
    mocks.listMembers.mockResolvedValue([record({ id: 'm-1' }), record({ id: 'm-2', name: 'Child' })]);
    mocks.listRelationships.mockResolvedValue([
      { id: 'rel-1', treeId: 'tree-1', memberId: 'm-1', relatedId: 'm-2', type: 'parent' },
    ]);

    const created = await useFamilyStore.getState().addRelationship('m-1', 'm-2', 'parent');

    expect(created.id).toBe('rel-1');
    expect(mocks.listMembers).toHaveBeenCalledWith('tree-1');
    expect(mocks.listRelationships).toHaveBeenCalledWith('tree-1');

    const child = useFamilyStore.getState().members.find((m) => m.id === 'm-2');
    expect(child?.parentIds).toEqual(['m-1']);
  });

  it('forwards the spouse type as-is (no direction reversal)', async () => {
    mocks.createRelationship.mockResolvedValue({
      id: 'rel-2',
      treeId: 'tree-1',
      memberId: 'm-1',
      relatedId: 'm-2',
      type: 'spouse',
    });
    mocks.listMembers.mockResolvedValue([record({ id: 'm-1' }), record({ id: 'm-2', name: 'Spouse' })]);
    mocks.listRelationships.mockResolvedValue([
      { id: 'rel-2', treeId: 'tree-1', memberId: 'm-1', relatedId: 'm-2', type: 'spouse' },
    ]);

    await useFamilyStore.getState().addRelationship('m-1', 'm-2', 'spouse');

    expect(mocks.createRelationship).toHaveBeenCalledWith('tree-1', 'm-1', 'm-2', 'spouse');
    const member = useFamilyStore.getState().members.find((m) => m.id === 'm-1');
    expect(member?.spouseIds).toEqual(['m-2']);
  });

  it('adapter failure is forwarded to the caller (not swallowed)', async () => {
    mocks.createRelationship.mockRejectedValue(new Error('Failed to save relationship'));

    await expect(
      useFamilyStore.getState().addRelationship('m-1', 'm-2', 'sibling'),
    ).rejects.toThrow('Failed to save relationship');
    expect(mocks.listMembers).not.toHaveBeenCalled();
  });
});
