/**
 * @vitest-environment jsdom
 *
 * v290 phase iii b: wiring Family Size stats into StatsSidebar.
 * StatsSidebar.generations.test.tsx pattern (v286): family store mocked via
 * vi.hoisted, getStatsApi mocked via vi.mock adapters index, test i18n instance
 * bundles both application locale JSONs.
 * The data comes from the v288 server endpoint via the adapter, not the client store.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import type { ReactNode } from 'react';
import type { FamilyMember, FamilyStats } from '../../../types/family';
import { StatsSidebar } from '../StatsSidebar';
import idCommon from '../../../lib/i18n/locales/id/common.json';
import enCommon from '../../../lib/i18n/locales/en/common.json';

interface FamilySizeRow {
  average: number | null;
  median: number | null;
  max: number;
  distribution: {
    zero: number;
    oneToTwo: number;
    threeToFour: number;
    fivePlus: number;
  };
  familyCount: number;
  excludedCount: number;
}

const { mockMembers, mockStats, mockTreeId, mockApi } = vi.hoisted(() => ({
  mockMembers: { list: [] as FamilyMember[] },
  mockStats: { value: null as FamilyStats | null },
  mockTreeId: { value: 'tree-1' as string | null },
  mockApi: { value: null as unknown },
}));

vi.mock('../../../store/familyStore', () => ({
  useFamilyStore: (selector?: (s: unknown) => unknown) => {
    const state = {
      members: mockMembers.list,
      stats: mockStats.value,
      currentFamilyTreeId: mockTreeId.value,
    };
    return selector ? selector(state) : state;
  },
}));

vi.mock('../../../lib/adapters', () => ({
  getStatsApi: () => mockApi.value,
}));

const testI18n = createInstance();
void testI18n.init({
  lng: 'id',
  fallbackLng: 'id',
  defaultNS: 'common',
  resources: {
    id: { common: idCommon },
    en: { common: enCommon },
  },
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

function baseStats(): FamilyStats {
  return {
    totalMembers: mockMembers.list.length,
    totalGenerations: 1,
    maleCount: 0,
    femaleCount: 0,
    ageDistribution: {},
    locationDistribution: {},
  } as FamilyStats;
}

const Wrapper = ({ children }: { children: ReactNode }) => (
  <I18nextProvider i18n={testI18n}>{children}</I18nextProvider>
);

function payloadFamilySize(overrides?: Partial<FamilySizeRow>): FamilySizeRow {
  return {
    average: 2.5,
    median: 2,
    max: 12,
    distribution: { zero: 1, oneToTwo: 4, threeToFour: 2, fivePlus: 1 },
    familyCount: 8,
    excludedCount: 0,
    ...overrides,
  };
}

function mockApiWith(
  impl: (treeId: string) => Promise<FamilySizeRow>,
): {
  getFamilySizeStats: (treeId: string) => Promise<FamilySizeRow>;
  getOldestLiving: () => Promise<never[]>;
  getGenerationsCount: () => Promise<{ generationCount: number }>;
  listUpcomingAnniversaries: () => Promise<never[]>;
  getPlaceDistribution: () => Promise<{ points: never[]; totalPlaced: number; excludedNoCoords: number }>;
  getFamilyDistribution: () => Promise<{ countries: never[]; totalWithPlace: number; excludedNoPlace: number }>;
} {
  return {
    getFamilySizeStats: vi.fn(impl),
    // Silent stub: the oldest living section is not rendered in the family size
    // wiring test; an empty array payload keeps the render minimal.
    getOldestLiving: vi.fn(() => Promise.resolve([])),
    getGenerationsCount: vi.fn(() => Promise.resolve({ generationCount: 1 })),
    listUpcomingAnniversaries: vi.fn(() => Promise.resolve([])),
    // Silent stub (empty payload): other sections are not rendered in the
    // family size wiring test; also closes the v399 stub debt.
    getPlaceDistribution: vi.fn(() => Promise.resolve({ points: [], totalPlaced: 0, excludedNoCoords: 0 })),
    getFamilyDistribution: vi.fn(() => Promise.resolve({ countries: [], totalWithPlace: 0, excludedNoPlace: 0 })),
  };
}

function renderSidebar(): ReturnType<typeof render> {
  mockStats.value = baseStats();
  mockMembers.list = [];
  return render(<StatsSidebar />, { wrapper: Wrapper });
}

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

afterEach(() => {
  cleanup();
});

describe('StatsSidebar Family Size wiring v290', () => {
  it('success: average median max familyCount render with 1 decimal', async () => {
    mockApi.value = mockApiWith(() => Promise.resolve(payloadFamilySize()));
    renderSidebar();
    expect(await screen.findByText('Ukuran Keluarga')).toBeTruthy();
    expect(screen.getByText('Rata-rata anak per keluarga')).toBeTruthy();
    expect(screen.getByText('2.5')).toBeTruthy();
    expect(screen.getByText('Median anak per keluarga')).toBeTruthy();
    expect(screen.getByText('2.0')).toBeTruthy();
    expect(screen.getByText('Keluarga terbesar')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText('Jumlah keluarga')).toBeTruthy();
    expect(screen.getByText('8')).toBeTruthy();
  });

  it('4 distribution buckets labeled and filled from dto.distribution', async () => {
    mockApi.value = mockApiWith(() => Promise.resolve(payloadFamilySize()));
    renderSidebar();
    expect(await screen.findByText('Ukuran Keluarga')).toBeTruthy();
    expect(screen.getByText('Tanpa anak')).toBeTruthy();
    expect(screen.getByText('1 sampai 2 anak')).toBeTruthy();
    expect(screen.getByText('4')).toBeTruthy();
    expect(screen.getByText('3 sampai 4 anak')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('5 anak atau lebih')).toBeTruthy();
  });

  it('dto.average null: the section does not render even if the fetch succeeds', async () => {
    mockApi.value = mockApiWith(() =>
      Promise.resolve(payloadFamilySize({ average: null, median: null })),
    );
    renderSidebar();
    await flush();
    expect(screen.queryByText('Ukuran Keluarga')).toBeNull();
  });

  it('api null (null mock adapter): the section does not render and does not crash', async () => {
    mockApi.value = null;
    renderSidebar();
    await flush();
    expect(screen.queryByText('Ukuran Keluarga')).toBeNull();
  });

  it('empty treeId: the api is not called and the section does not render', async () => {
    const spy = mockApiWith(() => Promise.resolve(payloadFamilySize()));
    mockApi.value = spy;
    mockTreeId.value = null;
    renderSidebar();
    await flush();
    expect(spy.getFamilySizeStats).not.toHaveBeenCalled();
    expect(screen.queryByText('Ukuran Keluarga')).toBeNull();
    mockTreeId.value = 'tree-1';
  });

  it('fetch rejects: the section does not render and does not crash', async () => {
    mockApi.value = mockApiWith(() => Promise.reject(new Error('network down')));
    renderSidebar();
    await flush();
    expect(screen.queryByText('Ukuran Keluarga')).toBeNull();
  });

  it('initial loading: the section does not render before the promise resolves', async () => {
    let resolveFn: (v: FamilySizeRow) => void = () => undefined;
    const pending = new Promise<FamilySizeRow>((resolve) => {
      resolveFn = resolve;
    });
    mockApi.value = mockApiWith(() => pending);
    renderSidebar();
    expect(screen.queryByText('Ukuran Keluarga')).toBeNull();
    await act(async () => {
      resolveFn(payloadFamilySize());
      await pending;
    });
    expect(await screen.findByText('Ukuran Keluarga')).toBeTruthy();
  });

  it('locale id and en: labels differ per locale', async () => {
    await testI18n.changeLanguage('id');
    mockApi.value = mockApiWith(() => Promise.resolve(payloadFamilySize()));
    renderSidebar();
    expect(await screen.findByText('Ukuran Keluarga')).toBeTruthy();
    expect(screen.getByText('Rata-rata anak per keluarga')).toBeTruthy();
    expect(screen.getByText('Tanpa anak')).toBeTruthy();
    cleanup();

    await testI18n.changeLanguage('en');
    mockApi.value = mockApiWith(() => Promise.resolve(payloadFamilySize()));
    renderSidebar();
    expect(await screen.findByText('Family Size')).toBeTruthy();
    expect(screen.getByText('Average children per family')).toBeTruthy();
    expect(screen.getByText('Median children per family')).toBeTruthy();
    expect(screen.getByText('Largest family')).toBeTruthy();
    expect(screen.getByText('Families')).toBeTruthy();
    expect(screen.getByText('No children')).toBeTruthy();
    expect(screen.getByText('1 to 2 children')).toBeTruthy();
    expect(screen.getByText('3 to 4 children')).toBeTruthy();
    expect(screen.getByText('5 or more children')).toBeTruthy();
    await testI18n.changeLanguage('id');
  });

  it('positive excludedCount: does not break the render', async () => {
    mockApi.value = mockApiWith(() => Promise.resolve(payloadFamilySize({ excludedCount: 7 })));
    renderSidebar();
    expect(await screen.findByText('Ukuran Keluarga')).toBeTruthy();
    expect(screen.getByText('2.5')).toBeTruthy();
    expect(screen.getByText('8')).toBeTruthy();
  });

  it('complete v288 contract payload: every value renders in full', async () => {
    mockApi.value = mockApiWith(() =>
      Promise.resolve(
        payloadFamilySize({
          average: 3.42,
          median: 3,
          max: 14,
          distribution: { zero: 2, oneToTwo: 4, threeToFour: 3, fivePlus: 1 },
          familyCount: 10,
          excludedCount: 1,
        }),
      ),
    );
    renderSidebar();
    expect(await screen.findByText('Ukuran Keluarga')).toBeTruthy();
    expect(screen.getByText('3.4')).toBeTruthy();
    expect(screen.getByText('3.0')).toBeTruthy();
    expect(screen.getByText('14')).toBeTruthy();
    expect(screen.getByText('10')).toBeTruthy();
    expect(screen.getByText('Tanpa anak')).toBeTruthy();
    expect(screen.getByText('1 sampai 2 anak')).toBeTruthy();
    expect(screen.getByText('3 sampai 4 anak')).toBeTruthy();
    expect(screen.getByText('5 anak atau lebih')).toBeTruthy();
  });

  it('a treeId change triggers a new call with the latest id', async () => {
    const spy = mockApiWith((treeId) =>
      Promise.resolve(payloadFamilySize({ max: treeId === 'tree-2' ? 20 : 12 })),
    );
    mockApi.value = spy;
    const { rerender } = renderSidebar();
    await flush();
    expect(spy.getFamilySizeStats).toHaveBeenCalledTimes(1);
    expect(spy.getFamilySizeStats).toHaveBeenCalledWith('tree-1');
    mockTreeId.value = 'tree-2';
    rerender(<StatsSidebar />);
    await flush();
    expect(spy.getFamilySizeStats).toHaveBeenCalledTimes(2);
    expect(spy.getFamilySizeStats).toHaveBeenLastCalledWith('tree-2');
    expect(screen.getByText('20')).toBeTruthy();
  });

  it('unmount while the promise is pending: the resolved value does not trigger a state update', async () => {
    let resolveFn: (v: FamilySizeRow) => void = () => undefined;
    const pending = new Promise<FamilySizeRow>((resolve) => {
      resolveFn = resolve;
    });
    mockApi.value = mockApiWith(() => pending);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { unmount } = renderSidebar();
    unmount();
    await act(async () => {
      resolveFn(payloadFamilySize());
      await pending;
    });
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
