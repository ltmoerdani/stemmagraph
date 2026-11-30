/**
 * dashboardStore unit test (fix/v471 P0/P2: tree cache leak).
 *
 * Contract this module guards:
 * 1. a successful fetch is authoritative: cache entries no longer returned by
 *    the server are discarded from state AND localStorage, so the dashboard
 *    stops calling GET /api/v1/trees/<id> for an already deleted tree
 *    (repeated 404).
 * 2. a failed fetch does NOT serve the cache as fresh data; the cache is kept
 *    only as an offline fallback with the `isStale` marker.
 * 3. clearCache() (called from the logout path) empties state and
 *    localStorage, so the previous account's tree names are not left on a
 *    shared device.
 *
 * zustand persist v5 takes `window.localStorage`, so both globals are stubbed
 * before the store module is imported (dynamic import below).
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

/** State actually written to localStorage (not just in-memory state). */
function persisted(): PersistedShape {
  const raw = hoisted.map.get(STORAGE_KEY);
  if (raw === undefined) throw new Error('dashboard persist state is not written yet');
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

describe('fetchTrees: server result is authoritative', () => {
  it('prunes cache entries no longer returned by the server (state + localStorage)', async () => {
    useDashboardStore.setState({ familyTrees: [tree('t-old'), tree('t-kept')] });
    hoisted.adapter.trees = [tree('t-kept')];

    await useDashboardStore.getState().fetchTrees();

    expect(treeIds()).toEqual(['t-kept']);
    expect(persisted().state.familyTrees.map((t) => t.id)).toEqual(['t-kept']);
    expect(hoisted.map.get(STORAGE_KEY)).not.toContain('t-old');
    expect(useDashboardStore.getState().isStale).toBe(false);
    expect(useDashboardStore.getState().isLoading).toBe(false);
  });

  it('a successful fetch on an empty list also clears the old cache', async () => {
    useDashboardStore.setState({ familyTrees: [tree('t-old')] });
    hoisted.adapter.trees = [];

    await useDashboardStore.getState().fetchTrees();

    expect(treeIds()).toEqual([]);
    expect(persisted().state.familyTrees).toEqual([]);
  });
});

describe('fetchTrees: a failure does not serve the cache as fresh data', () => {
  it('the cache is kept as an offline fallback with isStale true', async () => {
    useDashboardStore.setState({ familyTrees: [tree('t-cache')] });
    hoisted.adapter.fail = new Error('network down');

    await useDashboardStore.getState().fetchTrees();

    expect(treeIds()).toEqual(['t-cache']);
    expect(useDashboardStore.getState().isStale).toBe(true);
    expect(useDashboardStore.getState().isLoading).toBe(false);
    expect(persisted().state.isStale).toBe(true);
  });

  it('a failure without cache does not mark an empty list as stale', async () => {
    hoisted.adapter.fail = new Error('network down');

    await useDashboardStore.getState().fetchTrees();

    expect(treeIds()).toEqual([]);
    expect(useDashboardStore.getState().isStale).toBe(false);
  });

  it('a successful fetch after a failure clears the stale marker', async () => {
    useDashboardStore.setState({ familyTrees: [tree('t-cache')], isStale: true });
    hoisted.adapter.trees = [tree('t-cache')];

    await useDashboardStore.getState().fetchTrees();

    expect(useDashboardStore.getState().isStale).toBe(false);
    expect(persisted().state.isStale).toBe(false);
  });
});

describe('clearCache: cleanup on logout', () => {
  it('empties state and removes tree names from localStorage', () => {
    useDashboardStore.setState({
      familyTrees: [tree('t-1', 'Secret Family')],
      viewMode: 'list',
    });
    expect(hoisted.map.get(STORAGE_KEY)).toContain('Secret Family');

    useDashboardStore.getState().clearCache();

    expect(useDashboardStore.getState().familyTrees).toEqual([]);
    expect(useDashboardStore.getState().isStale).toBe(false);
    expect(useDashboardStore.getState().isLoading).toBe(false);
    expect(persisted().state.familyTrees).toEqual([]);
    expect(hoisted.map.get(STORAGE_KEY)).not.toContain('Secret Family');
  });

  it('keeps the view preference, which is not private data', () => {
    useDashboardStore.setState({ familyTrees: [tree('t-1')], viewMode: 'list' });

    useDashboardStore.getState().clearCache();

    expect(useDashboardStore.getState().viewMode).toBe('list');
    expect(persisted().state.viewMode).toBe('list');
  });

  it('idempotent: calling it twice still yields empty state', () => {
    useDashboardStore.setState({ familyTrees: [tree('t-1')] });

    useDashboardStore.getState().clearCache();
    useDashboardStore.getState().clearCache();

    expect(useDashboardStore.getState().familyTrees).toEqual([]);
    expect(persisted().state.familyTrees).toEqual([]);
  });
});
