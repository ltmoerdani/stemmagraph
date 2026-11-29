/**
 * @vitest-environment jsdom
 *
 * GOAL v154-iii: wiring TemplatePicker ke Dashboard (empty state).
 * Pola vi.hoisted + vi.mock mengikuti Dashboard.dedup.test.tsx (v148-ii).
 * Fokus: picker hanya tampil saat pohon kosong, klik kartu template memanggil
 * createFamilyTree dengan nama template, lalu seed anggota dijalankan SETELAH
 * pohon terbuat (v154 lanjutan), dan tidak ada render picker saat pohon sudah ada.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { Dashboard } from '../Dashboard';

const { mockDashboard, mockApplySeedTemplate, mockSeedAdapterRef } = vi.hoisted(() => ({
  mockDashboard: {
    familyTrees: [] as Array<Record<string, unknown>>,
    createFamilyTree: vi.fn(),
    fetchTrees: vi.fn(),
  },
  mockApplySeedTemplate: vi.fn(),
  // Adapter aktif yang dipakai Dashboard; diganti {} untuk kasus capability null.
  mockSeedAdapterRef: { current: {} as Record<string, unknown> },
}));

vi.mock('../../../store/authStore', () => ({
  useAuthStore: (selector?: (s: unknown) => unknown) => {
    const state = {
      user: { name: 'Pengguna Uji', email: 'uji@example.com', avatar: null },
    };
    return selector ? selector(state) : state;
  },
}));

vi.mock('../../../store/dashboardStore', () => ({
  useDashboardStore: (selector?: (s: unknown) => unknown) => {
    const state = {
      familyTrees: mockDashboard.familyTrees,
      viewMode: 'card',
      setViewMode: vi.fn(),
      createFamilyTree: mockDashboard.createFamilyTree,
      fetchTrees: mockDashboard.fetchTrees,
    };
    return selector ? selector(state) : state;
  },
}));

vi.mock('../../../store/familyStore', () => ({
  useFamilyStore: (selector: (s: unknown) => unknown) => selector({ members: [] }),
}));

vi.mock('../../../utils/routing', () => ({ navigate: vi.fn() }));

vi.mock('../../../lib/i18n', () => ({ formatDate: () => '' }));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'id' },
  }),
}));

vi.mock('../../lib/genealogy/build-merge-proposal', () => ({
  buildMergeProposal: vi.fn(),
}));

// Pertahankan export asli lib/adapters (panel lain memakainya), hanya getAdapter
// yang diarahkan ke adapter uji.
vi.mock('../../../lib/adapters', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../lib/adapters')>();
  return { ...actual, getAdapter: () => mockSeedAdapterRef.current };
});

vi.mock('../../../lib/onboarding/applySeedTemplate', () => ({
  applySeedTemplate: mockApplySeedTemplate,
}));

const TREE_A = {
  id: 'tree-a',
  name: 'Pohon A',
  role: 'owner',
  memberCount: 3,
  generationCount: 2,
  createdAt: '2026-01-01T00:00:00Z',
  lastUpdated: '2026-01-02T00:00:00Z',
};

beforeEach(() => {
  mockDashboard.familyTrees = [];
  mockDashboard.createFamilyTree = vi.fn();
  mockDashboard.fetchTrees = vi.fn();
  mockApplySeedTemplate.mockReset();
  mockApplySeedTemplate.mockResolvedValue({ membersCreated: 4, relationshipsCreated: 4, failures: [] });
  // Adapter uji lengkap: capability guard Dashboard harus lolos.
  mockSeedAdapterRef.current = {
    listMembers: vi.fn().mockResolvedValue([]),
    createMember: vi.fn(),
    createRelationship: vi.fn(),
  };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Dashboard onboarding wiring (v154-iii)', () => {
  it('kasus 1: picker template tampil saat belum ada pohon', () => {
    render(<Dashboard />);
    expect(screen.getByTestId('onboarding-template-picker')).toBeTruthy();
    expect(screen.getByTestId('template-card-keluarga-inti')).toBeTruthy();
  });

  it('kasus 2: picker tidak tampil saat sudah ada pohon', () => {
    mockDashboard.familyTrees = [TREE_A];
    render(<Dashboard />);
    expect(screen.queryByTestId('onboarding-template-picker')).toBeNull();
    expect(screen.queryByTestId('template-card-keluarga-inti')).toBeNull();
  });

  it('kasus 3: klik kartu template memanggil createFamilyTree dengan nama template', async () => {
    mockDashboard.createFamilyTree.mockResolvedValue(TREE_A);
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('template-card-keluarga-inti'));
    await vi.waitFor(() => {
      expect(mockDashboard.createFamilyTree).toHaveBeenCalledTimes(1);
    });
    expect(mockDashboard.createFamilyTree).toHaveBeenCalledWith('Keluarga Inti');
    // Tunggu alur seed selesai agar promise tidak bocor ke test berikutnya.
    await vi.waitFor(() => {
      expect(mockDashboard.fetchTrees).toHaveBeenCalledTimes(1);
    });
  });

  it('kasus 4: klik kartu tarombo-batak memanggil createFamilyTree nama Tarombo', async () => {
    mockDashboard.createFamilyTree.mockResolvedValue(TREE_A);
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('template-card-tarombo-batak'));
    await vi.waitFor(() => {
      expect(mockDashboard.createFamilyTree).toHaveBeenCalledWith('Tarombo (Batak)');
    });
    await vi.waitFor(() => {
      expect(mockDashboard.fetchTrees).toHaveBeenCalledTimes(1);
    });
  });

  it('kasus 5: klik kartu zupu memanggil createFamilyTree nama Zupu', async () => {
    mockDashboard.createFamilyTree.mockResolvedValue(TREE_A);
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('template-card-zupu'));
    await vi.waitFor(() => {
      expect(mockDashboard.createFamilyTree).toHaveBeenCalledWith('Zupu (Silsilah Klan)');
    });
    await vi.waitFor(() => {
      expect(mockDashboard.fetchTrees).toHaveBeenCalledTimes(1);
    });
  });

  it('kasus 6: createFamilyTree gagal tidak melempar crash dan picker tetap ada', async () => {
    mockDashboard.createFamilyTree.mockRejectedValue(new Error('db down'));
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('template-card-keluarga-inti'));
    await vi.waitFor(() => {
      expect(mockDashboard.createFamilyTree).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByTestId('onboarding-seed-error')).toBeTruthy();
    expect(screen.getByTestId('onboarding-template-picker')).toBeTruthy();
  });

  it('kasus 7: klik ganda cepat hanya memanggil createFamilyTree satu kali', async () => {
    mockDashboard.createFamilyTree.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(TREE_A), 50)),
    );
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('template-card-keluarga-inti'));
    fireEvent.click(screen.getByTestId('template-card-keluarga-inti'));
    await vi.waitFor(() => {
      expect(mockDashboard.createFamilyTree).toHaveBeenCalledTimes(1);
    });
    // Selesaikan alur seed (timer 50ms) di dalam test ini, bukan di test berikutnya.
    await vi.waitFor(() => {
      expect(mockDashboard.fetchTrees).toHaveBeenCalledTimes(1);
    });
    expect(mockApplySeedTemplate).toHaveBeenCalledTimes(1);
  });

  it('kasus 8: judul empty state dan picker tampil bersama di card view', () => {
    render(<Dashboard />);
    expect(screen.getByText('dashboard.emptyTitle')).toBeTruthy();
    expect(screen.getByTestId('onboarding-template-picker')).toBeTruthy();
  });

  it('kasus 9: seed template dijalankan setelah pohon dibuat, lalu daftar disegarkan', async () => {
    mockDashboard.createFamilyTree.mockResolvedValue(TREE_A);
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('template-card-keluarga-inti'));

    await vi.waitFor(() => {
      expect(mockApplySeedTemplate).toHaveBeenCalledTimes(1);
    });

    const payload = mockApplySeedTemplate.mock.calls[0][0] as {
      treeId: string;
      template: { templateId: string };
    };
    expect(payload.treeId).toBe('tree-a');
    expect(payload.template.templateId).toBe('keluarga-inti');

    const createOrder = mockDashboard.createFamilyTree.mock.invocationCallOrder[0];
    const seedOrder = mockApplySeedTemplate.mock.invocationCallOrder[0];
    expect(createOrder).toBeLessThan(seedOrder);

    await vi.waitFor(() => {
      expect(mockDashboard.fetchTrees).toHaveBeenCalled();
    });
  });

  it('kasus 10: kegagalan sebagian menampilkan banner jumlah masalah', async () => {
    mockDashboard.createFamilyTree.mockResolvedValue(TREE_A);
    mockApplySeedTemplate.mockResolvedValue({
      membersCreated: 3,
      relationshipsCreated: 1,
      failures: ['gagal membuat anggota Person C: boom'],
    });
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('template-card-keluarga-inti'));

    const banner = await screen.findByTestId('onboarding-seed-error');
    expect(banner.textContent).toContain('dashboard.seedPartialFailure');
    // Pohon tetap tersedia bagi pengguna meski seed sebagian gagal.
    expect(mockDashboard.fetchTrees).toHaveBeenCalled();
  });

  it('kasus 11: adapter tanpa createMember melewati seed dan melaporkan template data unavailable', async () => {
    mockSeedAdapterRef.current = {};
    mockDashboard.createFamilyTree.mockResolvedValue(TREE_A);
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('template-card-keluarga-inti'));

    const banner = await screen.findByTestId('onboarding-seed-error');
    expect(banner.textContent).toContain('dashboard.seedTemplateUnavailable');
    expect(mockApplySeedTemplate).not.toHaveBeenCalled();
  });

  it('kasus 12: status sibuk seed tampil selama pohon/seed masih berjalan', async () => {
    let resolveTree: (value: typeof TREE_A) => void = () => {};
    mockDashboard.createFamilyTree.mockImplementation(
      () => new Promise((resolve) => { resolveTree = resolve as (value: typeof TREE_A) => void; }),
    );
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('template-card-keluarga-inti'));

    await vi.waitFor(() => {
      expect(screen.getByTestId('onboarding-seed-busy')).toBeTruthy();
    });

    resolveTree(TREE_A);
    await vi.waitFor(() => {
      expect(mockApplySeedTemplate).toHaveBeenCalledTimes(1);
    });
    await vi.waitFor(() => {
      expect(screen.queryByTestId('onboarding-seed-busy')).toBeNull();
    });
  });
});
