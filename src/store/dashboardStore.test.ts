/**
 * Unit test dashboardStore (fix/v471 P0/P2 — kebocoran cache tree).
 *
 * Kontrak yang dijaga modul ini:
 * 1. fetch sukses bersifat otoritatif: entri cache yang tidak lagi
 *    dikembalikan server ikut terbuang dari state DAN localStorage, supaya
 *    dashboard tidak memanggil GET /api/v1/trees/<id> untuk tree yang sudah
 *    dihapus (404 berulang).
 * 2. fetch gagal TIDAK menyajikan cache sebagai data segar; cache hanya
 *    dipertahankan sebagai fallback offline dengan penanda `isStale`.
 * 3. clearCache() (dipanggil jalur logout) mengosongkan state dan
 *    localStorage, sehingga nama tree akun sebelumnya tidak tertinggal di
 *    perangkat bersama.
 *
 * zustand persist v5 mengambil `window.localStorage`, jadi kedua global
 * dipasang sebelum modul store diimpor (dynamic import di bawah).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FamilyTreeRecord } from '../lib/adapters';

const hoisted = vi.hoisted(() => {
  const map = new Map<string, string>();
  return {
    map,
    adapter: {
      trees: [] as FamilyTreeRecord[],
      fail: null as Error | null,
    },
  };
});

function memoryStorage() {
  return {
    getItem: (key: string): string | null => hoisted.map.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      hoisted.map.set(key, value);
    },
    removeItem: (key: string): void => {
      hoisted.map.delete(key);
    },
  };
}

vi.stubGlobal('window', { localStorage: memoryStorage() });
vi.stubGlobal('localStorage', memoryStorage());

vi.mock('@/lib/adapters', () => ({
  getAdapter: () => ({
    listTrees: async (): Promise<FamilyTreeRecord[]> => {
      if (hoisted.adapter.fail) throw hoisted.adapter.fail;
      return hoisted.adapter.trees;
    },
  }),
}));

const { useDashboardStore } = await import('./dashboardStore');

const STORAGE_KEY = 'dashboard-storage';

function tree(id: string, name = id): FamilyTreeRecord {
  return {
    id,
    name,
    memberCount: 0,
    generationCount: 0,
    lastUpdated: '2026-01-01T00:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

interface PersistedShape {
  state: {
    familyTrees: Array<{ id: string; name: string }>;
    viewMode: string;
    isStale: boolean;
  };
  version: number;
}

/** State yang benar-benar tertulis di localStorage (bukan hanya state memori). */
function persisted(): PersistedShape {
  const raw = hoisted.map.get(STORAGE_KEY);
  if (raw === undefined) throw new Error('state persist dashboard belum tertulis');
  return JSON.parse(raw) as PersistedShape;
}

function treeIds(): string[] {
  return useDashboardStore.getState().familyTrees.map((t) => t.id);
}

beforeEach(() => {
  hoisted.adapter.trees = [];
  hoisted.adapter.fail = null;
  useDashboardStore.setState({
    familyTrees: [],
    viewMode: 'card',
    isLoading: false,
    isStale: false,
  });
  hoisted.map.delete(STORAGE_KEY);
});

describe('fetchTrees: hasil server otoritatif', () => {
  it('memangkas entri cache yang tidak lagi dikembalikan server (state + localStorage)', async () => {
    useDashboardStore.setState({ familyTrees: [tree('t-lama'), tree('t-tetap')] });
    hoisted.adapter.trees = [tree('t-tetap')];

    await useDashboardStore.getState().fetchTrees();

    expect(treeIds()).toEqual(['t-tetap']);
    expect(persisted().state.familyTrees.map((t) => t.id)).toEqual(['t-tetap']);
    expect(hoisted.map.get(STORAGE_KEY)).not.toContain('t-lama');
    expect(useDashboardStore.getState().isStale).toBe(false);
    expect(useDashboardStore.getState().isLoading).toBe(false);
  });

  it('fetch sukses pada daftar kosong juga mengosongkan cache lama', async () => {
    useDashboardStore.setState({ familyTrees: [tree('t-lama')] });
    hoisted.adapter.trees = [];

    await useDashboardStore.getState().fetchTrees();

    expect(treeIds()).toEqual([]);
    expect(persisted().state.familyTrees).toEqual([]);
  });
});

describe('fetchTrees: kegagalan tidak menyajikan cache sebagai data segar', () => {
  it('cache dipertahankan sebagai fallback offline dengan isStale true', async () => {
    useDashboardStore.setState({ familyTrees: [tree('t-cache')] });
    hoisted.adapter.fail = new Error('jaringan putus');

    await useDashboardStore.getState().fetchTrees();

    expect(treeIds()).toEqual(['t-cache']);
    expect(useDashboardStore.getState().isStale).toBe(true);
    expect(useDashboardStore.getState().isLoading).toBe(false);
    expect(persisted().state.isStale).toBe(true);
  });

  it('kegagalan tanpa cache tidak memberi label stale pada daftar kosong', async () => {
    hoisted.adapter.fail = new Error('jaringan putus');

    await useDashboardStore.getState().fetchTrees();

    expect(treeIds()).toEqual([]);
    expect(useDashboardStore.getState().isStale).toBe(false);
  });

  it('fetch sukses setelah kegagalan membersihkan penanda stale', async () => {
    useDashboardStore.setState({ familyTrees: [tree('t-cache')], isStale: true });
    hoisted.adapter.trees = [tree('t-cache')];

    await useDashboardStore.getState().fetchTrees();

    expect(useDashboardStore.getState().isStale).toBe(false);
    expect(persisted().state.isStale).toBe(false);
  });
});

describe('clearCache: pembersihan saat logout', () => {
  it('mengosongkan state dan menghapus nama tree dari localStorage', () => {
    useDashboardStore.setState({
      familyTrees: [tree('t-1', 'Keluarga Rahasia')],
      viewMode: 'list',
    });
    expect(hoisted.map.get(STORAGE_KEY)).toContain('Keluarga Rahasia');

    useDashboardStore.getState().clearCache();

    expect(useDashboardStore.getState().familyTrees).toEqual([]);
    expect(useDashboardStore.getState().isStale).toBe(false);
    expect(useDashboardStore.getState().isLoading).toBe(false);
    expect(persisted().state.familyTrees).toEqual([]);
    expect(hoisted.map.get(STORAGE_KEY)).not.toContain('Keluarga Rahasia');
  });

  it('mempertahankan preferensi tampilan yang bukan data privat', () => {
    useDashboardStore.setState({ familyTrees: [tree('t-1')], viewMode: 'list' });

    useDashboardStore.getState().clearCache();

    expect(useDashboardStore.getState().viewMode).toBe('list');
    expect(persisted().state.viewMode).toBe('list');
  });

  it('idempoten: dipanggil dua kali tetap menghasilkan state kosong', () => {
    useDashboardStore.setState({ familyTrees: [tree('t-1')] });

    useDashboardStore.getState().clearCache();
    useDashboardStore.getState().clearCache();

    expect(useDashboardStore.getState().familyTrees).toEqual([]);
    expect(persisted().state.familyTrees).toEqual([]);
  });
});
