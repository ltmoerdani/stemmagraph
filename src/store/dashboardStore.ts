import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { getAdapter } from '@/lib/adapters';
import type { FamilyTreeRecord } from '@/lib/adapters';

interface DashboardState {
  familyTrees: FamilyTreeRecord[];
  viewMode: 'card' | 'list';
  isLoading: boolean;
  /**
   * true = daftar yang ditampilkan berasal dari cache lokal (offline
   * fallback), bukan hasil fetch server terakhir yang sukses. Hanya fetch
   * sukses atau `clearCache()` yang mengembalikannya ke false, jadi UI bisa
   * membedakan data segar dari cache basi.
   */
  isStale: boolean;

  // Actions
  fetchTrees: () => Promise<void>;
  setViewMode: (mode: 'card' | 'list') => void;
  createFamilyTree: (name: string) => Promise<FamilyTreeRecord>;
  updateFamilyTree: (id: string, updates: Partial<FamilyTreeRecord>) => Promise<void>;
  deleteFamilyTree: (id: string) => Promise<void>;
  /**
   * Buang cache lokal (daftar tree + penanda stale) dan tulis keadaan kosong
   * ke localStorage. Dipanggil dari jalur logout supaya nama tree akun
   * sebelumnya tidak tertinggal di perangkat bersama.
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
          // Hasil server bersifat otoritatif: daftar lokal DIGANTI penuh,
          // bukan digabung. Entri yang sudah tidak ada di server (mis. tree
          // yang dihapus di perangkat lain) ikut terbuang sehingga dashboard
          // berhenti memanggil GET /api/v1/trees/<id> untuk id mati (404).
          set({ familyTrees: trees, isStale: false, isLoading: false });
        } catch {
          set((state) => ({
            isLoading: false,
            // Gagal fetch: cache dipertahankan sebagai fallback offline,
            // tetapi tidak pernah disajikan seolah-olah data segar.
            isStale: state.familyTrees.length > 0,
          }));
        }
      },

      setViewMode: (mode) => set({ viewMode: mode }),

      createFamilyTree: async (name) => {
        const adapter = getAdapter();
        const newTree = await adapter.createTree({ name });
        // Data baru dari server: daftar kembali dianggap segar.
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
        // Nilai kosong ikut ditulis ke localStorage oleh middleware persist,
        // jadi nama tree tidak tersisa di perangkat setelah logout.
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