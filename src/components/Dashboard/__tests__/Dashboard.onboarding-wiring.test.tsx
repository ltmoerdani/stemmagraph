/**
 * @vitest-environment jsdom
 *
 * GOAL v154-iii: TemplatePicker wiring into the Dashboard (empty state).
 * The vi.hoisted + vi.mock pattern follows Dashboard.dedup.test.tsx (v148-ii).
 * Focus: the picker renders only when the tree is empty, clicking a template card calls
 * createFamilyTree with the template name, then member seeding runs AFTER
 * the tree is created (v154 follow-up), and there is no picker render when a tree already exists.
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
  // Active adapter used by the Dashboard; replaced with {} for the null-capability case.
  mockSeedAdapterRef: { current: {} as Record<string, unknown> },
}));

vi.mock('../../../store/authStore', () => ({
  useAuthStore: (selector?: (s: unknown) => unknown) => {
    const state = {
      user: { name: 'Test User', email: 'test@example.com', avatar: null },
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

// Keep the original lib/adapters exports (other panels use them), only getAdapter
// is pointed at the test adapter.
vi.mock('../../../lib/adapters', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../lib/adapters')>();
  return { ...actual, getAdapter: () => mockSeedAdapterRef.current };
});

vi.mock('../../../lib/onboarding/applySeedTemplate', () => ({
  applySeedTemplate: mockApplySeedTemplate,
}));

const TREE_A = {
  id: 'tree-a',
  name: 'Tree A',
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
  // Complete test adapter: the Dashboard capability guard must pass.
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
  it('case 1: the template picker renders when there is no tree yet', () => {
    render(<Dashboard />);
    expect(screen.getByTestId('onboarding-template-picker')).toBeTruthy();
    expect(screen.getByTestId('template-card-keluarga-inti')).toBeTruthy();
  });

  it('case 2: the picker does not render when a tree already exists', () => {
    mockDashboard.familyTrees = [TREE_A];
    render(<Dashboard />);
    expect(screen.queryByTestId('onboarding-template-picker')).toBeNull();
    expect(screen.queryByTestId('template-card-keluarga-inti')).toBeNull();
  });

  it('case 3: clicking a template card calls createFamilyTree with the template name', async () => {
    mockDashboard.createFamilyTree.mockResolvedValue(TREE_A);
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('template-card-keluarga-inti'));
    await vi.waitFor(() => {
      expect(mockDashboard.createFamilyTree).toHaveBeenCalledTimes(1);
    });
    expect(mockDashboard.createFamilyTree).toHaveBeenCalledWith('Nuclear Family');
    // Wait for the seed flow to finish so the promise does not leak into the next test.
    await vi.waitFor(() => {
      expect(mockDashboard.fetchTrees).toHaveBeenCalledTimes(1);
    });
  });

  it('case 4: clicking the tarombo-batak card calls createFamilyTree with the Tarombo name', async () => {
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

  it('case 5: clicking the zupu card calls createFamilyTree with the Zupu name', async () => {
    mockDashboard.createFamilyTree.mockResolvedValue(TREE_A);
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('template-card-zupu'));
    await vi.waitFor(() => {
      expect(mockDashboard.createFamilyTree).toHaveBeenCalledWith('Zupu (Clan Genealogy)');
    });
    await vi.waitFor(() => {
      expect(mockDashboard.fetchTrees).toHaveBeenCalledTimes(1);
    });
  });

  it('case 6: a failing createFamilyTree does not throw a crash and the picker stays', async () => {
    mockDashboard.createFamilyTree.mockRejectedValue(new Error('db down'));
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('template-card-keluarga-inti'));
    await vi.waitFor(() => {
      expect(mockDashboard.createFamilyTree).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByTestId('onboarding-seed-error')).toBeTruthy();
    expect(screen.getByTestId('onboarding-template-picker')).toBeTruthy();
  });

  it('case 7: a fast double click calls createFamilyTree only once', async () => {
    mockDashboard.createFamilyTree.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(TREE_A), 50)),
    );
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('template-card-keluarga-inti'));
    fireEvent.click(screen.getByTestId('template-card-keluarga-inti'));
    await vi.waitFor(() => {
      expect(mockDashboard.createFamilyTree).toHaveBeenCalledTimes(1);
    });
    // Finish the seed flow (50ms timer) inside this test, not in the next one.
    await vi.waitFor(() => {
      expect(mockDashboard.fetchTrees).toHaveBeenCalledTimes(1);
    });
    expect(mockApplySeedTemplate).toHaveBeenCalledTimes(1);
  });

  it('case 8: the empty state title and the picker render together in card view', () => {
    render(<Dashboard />);
    expect(screen.getByText('dashboard.emptyTitle')).toBeTruthy();
    expect(screen.getByTestId('onboarding-template-picker')).toBeTruthy();
  });

  it('case 9: template seeding runs after the tree is created, then the list is refreshed', async () => {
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

  it('case 10: a partial failure shows a banner with the issue count', async () => {
    mockDashboard.createFamilyTree.mockResolvedValue(TREE_A);
    mockApplySeedTemplate.mockResolvedValue({
      membersCreated: 3,
      relationshipsCreated: 1,
      failures: ['failed to create member Person C: boom'],
    });
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('template-card-keluarga-inti'));

    const banner = await screen.findByTestId('onboarding-seed-error');
    expect(banner.textContent).toContain('dashboard.seedPartialFailure');
    // The tree stays available to the user even if seeding partially fails.
    expect(mockDashboard.fetchTrees).toHaveBeenCalled();
  });

  it('case 11: an adapter without createMember skips seeding and reports template data unavailable', async () => {
    mockSeedAdapterRef.current = {};
    mockDashboard.createFamilyTree.mockResolvedValue(TREE_A);
    render(<Dashboard />);
    fireEvent.click(screen.getByTestId('template-card-keluarga-inti'));

    const banner = await screen.findByTestId('onboarding-seed-error');
    expect(banner.textContent).toContain('dashboard.seedTemplateUnavailable');
    expect(mockApplySeedTemplate).not.toHaveBeenCalled();
  });

  it('case 12: the seed busy status renders while the tree/seed is still running', async () => {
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
