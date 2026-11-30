import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { getAdapter } from '@/lib/adapters';
import type { FamilyTreeRecord } from '@/lib/adapters';

interface DashboardState {
  familyTrees: FamilyTreeRecord[];
  viewMode: 'card' | 'list';
  isLoading: boolean;
  /**
   * true = the displayed list comes from the local cache (offline fallback),
   * not the last successful server fetch. Only a successful fetch or
   * `clearCache()` returns it to false, so the UI can tell fresh data from a
   * stale cache.
   */
  isStale: boolean;

  // Actions
  fetchTrees: () => Promise<void>;
  setViewMode: (mode: 'card' | 'list') => void;
  createFamilyTree: (name: string) => Promise<FamilyTreeRecord>;
  updateFamilyTree: (id: string, updates: Partial<FamilyTreeRecord>) => Promise<void>;
  deleteFamilyTree: (id: string) => Promise<void>;
  /**
   * Discard the local cache (tree list + stale marker) and write the empty
   * state to localStorage. Called from the logout path so the previous
   * account's tree names are not left behind on a shared device.
   */
  clearCache: () => void;
}

export const useDashboardStore = create<DashboardState>()(
  persist(
    (set) => ({
      familyTrees: [],
      viewMode: 'card',
      isLoading: false,
      isStale: false,

      fetchTrees: async () => {
        set({ isLoading: true });
        try {
          const adapter = getAdapter();
          const trees = await adapter.listTrees();
          // The server result is authoritative: the local list is REPLACED
          // wholesale, not merged. Entries no longer present on the server
          // (for example a tree deleted on another device) are discarded too,
          // so the dashboard stops calling GET /api/v1/trees/<id> for dead ids
          // (404).
          set({ familyTrees: trees, isStale: false, isLoading: false });
        } catch {
          set((state) => ({
            isLoading: false,
            // Failed fetch: the cache is kept as an offline fallback, but it
            // is never served as if it were fresh data.
            isStale: state.familyTrees.length > 0,
          }));
        }
      },

      setViewMode: (mode) => set({ viewMode: mode }),

      createFamilyTree: async (name) => {
        const adapter = getAdapter();
        const newTree = await adapter.createTree({ name });
        // Fresh data from the server: the list is considered fresh again.
        set((state) => ({
          familyTrees: [...state.familyTrees, newTree],
          isStale: false,
        }));
        return newTree;
      },

      updateFamilyTree: async (id, updates) => {
        const adapter = getAdapter();
        const updated = await adapter.updateTree(id, updates);
        set((state) => ({
          familyTrees: state.familyTrees.map((tree) =>
            tree.id === id ? { ...tree, ...updated } : tree,
          ),
        }));
      },

      deleteFamilyTree: async (id) => {
        const adapter = getAdapter();
        await adapter.deleteTree(id);
        set((state) => ({
          familyTrees: state.familyTrees.filter((tree) => tree.id !== id),
        }));
      },

      clearCache: () => {
        // The empty value is written to localStorage by the persist
        // middleware too, so tree names do not remain on the device after
        // logout.
        set({ familyTrees: [], isStale: false, isLoading: false });
      },
    }),
    {
      name: 'dashboard-storage',
      partialize: (state) => ({
        familyTrees: state.familyTrees,
        viewMode: state.viewMode,
        isStale: state.isStale,
      }),
    },
  ),
);