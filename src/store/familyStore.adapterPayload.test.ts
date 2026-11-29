/**
 * Regresi payload adapter: marga & haulOverrideDate harus benar-benar sampai
 * ke adapter.
 *
 * UnifiedMemberModal mengumpulkan marga dan haulOverrideDate, tetapi
 * addMember/updateMember/addMemberWithRelationship menyusun payload dari
 * daftar field eksplisit yang tidak memuat keduanya, sehingga nilainya hilang
 * sebelum createMember/updateMember. Test ini mengunci kontrak: field yang
 * dikirim modal terlihat di payload adapter, guard "tanpa pohon aktif" tetap
 * melempar error nyata, hitung ulang generation tetap, dan hydrateMembers
 * memetakan balik kedua kolom dari record adapter.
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

describe('addMember: field modal diteruskan ke adapter', () => {
  it('meneruskan marga dan haulOverrideDate ke adapter.createMember', async () => {
    await useFamilyStore.getState().addMember(member({ marga: 'Simanjuntak', haulOverrideDate: '2026-11-15' }));

    const call = mocks.createMember.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(call[0]).toBe('tree-1');
    expect(call[1]['marga']).toBe('Simanjuntak');
    expect(call[1]['haulOverrideDate']).toBe('2026-11-15');
  });

  it('anggota hidup tanpa haul: marga tetap ikut, haulOverrideDate undefined', async () => {
    await useFamilyStore.getState().addMember(member({ marga: 'Sitompul', isAlive: true, deathDate: undefined }));

    const payload = payloadOf(mocks.createMember);
    expect(payload['marga']).toBe('Sitompul');
    expect(payload['haulOverrideDate']).toBeUndefined();
  });

  it('tanpa pohon aktif tetap melempar dan tidak memanggil adapter', async () => {
    useFamilyStore.setState({ currentFamilyTreeId: null });

    await expect(useFamilyStore.getState().addMember(member({ marga: 'Sitompul' }))).rejects.toThrow(
      /No active family tree/,
    );
    expect(mocks.createMember).not.toHaveBeenCalled();
  });
});

describe('addMemberWithRelationship: field modal diteruskan ke adapter', () => {
  it('meneruskan marga dan haulOverrideDate serta tetap menghitung ulang generation', async () => {
    useFamilyStore.setState({ members: [member({ id: 'target-1', generation: 2 })] });

    await useFamilyStore.getState().addMemberWithRelationship(
      member({ marga: 'Simanjuntak', haulOverrideDate: '2026-11-15' }),
      'father',
      'target-1',
    );

    const payload = payloadOf(mocks.createMember);
    expect(payload['marga']).toBe('Simanjuntak');
    expect(payload['haulOverrideDate']).toBe('2026-11-15');
    // 'father' = satu generasi di atas target (2 - 1).
    expect(payload['generation']).toBe(1);
    expect(mocks.createRelationship).toHaveBeenCalledWith('tree-1', 'm-1', 'target-1', 'parent');
  });
});

describe('updateMember: field modal diteruskan ke adapter', () => {
  it('meneruskan marga dan haulOverrideDate ke adapter.updateMember', async () => {
    await useFamilyStore
      .getState()
      .updateMember('m-1', { name: 'Opung Sitompul', marga: 'Sitompul', haulOverrideDate: '2027-11-14' });

    const call = mocks.updateMember.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(call[0]).toBe('m-1');
    expect(call[1]['marga']).toBe('Sitompul');
    expect(call[1]['haulOverrideDate']).toBe('2027-11-14');
  });

  it('key haulOverrideDate bernilai undefined dikirim null supaya override terhapus', async () => {
    await useFamilyStore.getState().updateMember('m-1', { name: 'Opung Sitompul', haulOverrideDate: undefined });

    const payload = payloadOf(mocks.updateMember);
    expect(payload['haulOverrideDate']).toBeNull();
  });

  it('tanpa key haulOverrideDate kolom tidak disentuh (undefined)', async () => {
    await useFamilyStore.getState().updateMember('m-1', { name: 'Opung Sitompul' });

    const payload = payloadOf(mocks.updateMember);
    expect(payload['haulOverrideDate']).toBeUndefined();
  });
});

describe('hydrateMembers: marga & haulOverrideDate terbaca balik', () => {
  it('memetakan marga dan haulOverrideDate dari record adapter', () => {
    const out = hydrateMembers([record({ marga: 'Simanjuntak', haulOverrideDate: '2026-11-15' })], []);

    expect(out[0].marga).toBe('Simanjuntak');
    expect(out[0].haulOverrideDate).toBe('2026-11-15');
  });

  it('record tanpa kedua kolom tetap aman (undefined)', () => {
    const out = hydrateMembers([record()], []);

    expect(out[0].marga).toBeUndefined();
    expect(out[0].haulOverrideDate).toBeUndefined();
  });

  it('payload name-only menyembunyikan marga dan haul override', () => {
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

// ─── BUG 1: relasi dari tarikan garis di canvas ────────────────────────
// onConnect dulu hanya menulis edge ke state React Flow lokal; relasi tidak
// pernah sampai ke adapter. Aksi addRelationship adalah satu-satunya jalan
// resmi menulis relasi hasil tarikan.

describe('addRelationship: garis canvas ditulis ke adapter (BUG 1)', () => {
  it('tanpa pohon aktif melempar error dan tidak memanggil adapter', async () => {
    useFamilyStore.setState({ currentFamilyTreeId: null });

    await expect(
      useFamilyStore.getState().addRelationship('m-1', 'm-2', 'parent'),
    ).rejects.toThrow(/No active family tree/);

    expect(mocks.createRelationship).not.toHaveBeenCalled();
    expect(mocks.listMembers).not.toHaveBeenCalled();
  });

  it('memanggil createRelationship dengan treeId dan arah relasi yang benar', async () => {
    await useFamilyStore.getState().addRelationship('m-1', 'm-2', 'parent');

    expect(mocks.createRelationship).toHaveBeenCalledTimes(1);
    expect(mocks.createRelationship).toHaveBeenCalledWith('tree-1', 'm-1', 'm-2', 'parent');
  });

  it('me-refetch members supaya edge canonical terbentuk dari data server', async () => {
    mocks.createRelationship.mockResolvedValue({
      id: 'rel-1',
      treeId: 'tree-1',
      memberId: 'm-1',
      relatedId: 'm-2',
      type: 'parent',
    });
    mocks.listMembers.mockResolvedValue([record({ id: 'm-1' }), record({ id: 'm-2', name: 'Anak' })]);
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

  it('meneruskan tipe spouse apa adanya (tanpa pembalikan arah)', async () => {
    mocks.createRelationship.mockResolvedValue({
      id: 'rel-2',
      treeId: 'tree-1',
      memberId: 'm-1',
      relatedId: 'm-2',
      type: 'spouse',
    });
    mocks.listMembers.mockResolvedValue([record({ id: 'm-1' }), record({ id: 'm-2', name: 'Pasangan' })]);
    mocks.listRelationships.mockResolvedValue([
      { id: 'rel-2', treeId: 'tree-1', memberId: 'm-1', relatedId: 'm-2', type: 'spouse' },
    ]);

    await useFamilyStore.getState().addRelationship('m-1', 'm-2', 'spouse');

    expect(mocks.createRelationship).toHaveBeenCalledWith('tree-1', 'm-1', 'm-2', 'spouse');
    const member = useFamilyStore.getState().members.find((m) => m.id === 'm-1');
    expect(member?.spouseIds).toEqual(['m-2']);
  });

  it('kegagalan adapter diteruskan ke pemanggil (tidak ditelan)', async () => {
    mocks.createRelationship.mockRejectedValue(new Error('Gagal menyimpan hubungan'));

    await expect(
      useFamilyStore.getState().addRelationship('m-1', 'm-2', 'sibling'),
    ).rejects.toThrow('Gagal menyimpan hubungan');
    expect(mocks.listMembers).not.toHaveBeenCalled();
  });
});
