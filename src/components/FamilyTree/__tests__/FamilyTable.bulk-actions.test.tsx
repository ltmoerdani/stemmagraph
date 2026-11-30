/**
 * @vitest-environment jsdom
 *
 * GOAL v479-bulk: the FamilyTable bulk action bar was previously inert (buttons without an
 * onClick). This test locks the new contract: client-side CSV export (download
 * stubbed, the CSV content still real from toCsv) and sequential bulk delete with
 * confirmation plus an inline report "X deleted, Y failed". The mock pattern imitates
 * marga-chip.test.tsx (fixture state via vi.hoisted, react-i18next stubbed).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import type { FamilyMember } from '../../../types/family';
import { FamilyTable } from '../FamilyTable';

const { mockState, mockDownloadCsv } = vi.hoisted(() => ({
  mockState: {
    members: [] as FamilyMember[],
    viewMode: { showAlive: true, showDeceased: true, selectedGeneration: null as number | null },
    searchQuery: '',
    selectedMember: null as FamilyMember | null,
    setSelectedMember: vi.fn(),
    deleteMember: vi.fn(),
  },
  mockDownloadCsv: vi.fn(),
}));

vi.mock('../../../store/familyStore', () => ({
  useFamilyStore: (selector?: (s: unknown) => unknown) =>
    selector ? selector(mockState) : mockState,
}));

// Only the download is stubbed; the real toCsv is used so the CSV content is locked too.
vi.mock('../bulk-actions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../bulk-actions')>();
  return { ...actual, downloadCsv: mockDownloadCsv };
});

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    // Mirror i18next closely enough for the table: prefer the English source
    // string carried as defaultValue and interpolate it, otherwise return key.
    t: (key: string, options?: Record<string, unknown>) => {
      const source = typeof options?.defaultValue === 'string' ? options.defaultValue : key;
      return source.replace(/\{\{(\w+)\}\}/g, (raw, name: string) =>
        options && name in options ? String(options[name]) : raw,
      );
    },
    i18n: { language: 'id' },
  }),
}));

vi.mock('../../../lib/i18n', () => ({
  formatDate: (value: string) => value,
}));

function member(partial: Partial<FamilyMember> & { id: string; name: string }): FamilyMember {
  return {
    birthDate: '1970-01-01',
    gender: 'M',
    isAlive: true,
    generation: 1,
    maritalStatus: 'single',
    ...partial,
  } as FamilyMember;
}

/** Click the row checkboxes 1..n (the header checkbox is not part of the selection). */
function selectRows(container: HTMLElement, count: number) {
  const boxes = container.querySelectorAll<HTMLInputElement>('tbody input[type="checkbox"]');
  for (let i = 0; i < count; i += 1) {
    fireEvent.click(boxes[i]);
  }
}

beforeEach(() => {
  mockState.members = [];
  mockState.viewMode = { showAlive: true, showDeceased: true, selectedGeneration: null };
  mockState.searchQuery = '';
  mockState.selectedMember = null;
  mockState.setSelectedMember = vi.fn();
  mockState.deleteMember = vi.fn().mockResolvedValue(undefined);
  mockDownloadCsv.mockReset();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('FamilyTable bulk actions v479-bulk', () => {
  it('case 1: the action bar only appears after a row is selected', () => {
    mockState.members = [
      member({ id: 'b', name: 'Ani Sitompul' }),
      member({ id: 'a', name: 'Budi Siregar' }),
    ];
    const view = render(<FamilyTable />);

    expect(screen.queryByTestId('family-table-bulk-export')).toBeNull();
    expect(screen.queryByTestId('family-table-bulk-delete')).toBeNull();

    selectRows(view.container, 2);

    const exportButton = screen.getByTestId('family-table-bulk-export') as HTMLButtonElement;
    const deleteButton = screen.getByTestId('family-table-bulk-delete') as HTMLButtonElement;
    expect(exportButton.disabled).toBe(false);
    expect(exportButton.getAttribute('aria-disabled')).toBe('false');
    expect(deleteButton.disabled).toBe(false);
  });

  it('case 2: buttons without a backend (Send Message, Group) are no longer rendered', () => {
    mockState.members = [member({ id: 'a', name: 'Budi Siregar' })];
    const { container } = render(<FamilyTable />);
    selectRows(container, 1);

    expect(screen.queryByText('Kirim Pesan')).toBeNull();
    expect(screen.queryByText('Grup')).toBeNull();
    // Only two bulk actions remain: export and delete.
    const actionsContainer = screen.getByTestId('family-table-bulk-export').parentElement;
    expect(actionsContainer?.querySelectorAll('button')).toHaveLength(2);
  });

  it('case 3: export downloads a CSV containing the selected members', () => {
    mockState.members = [
      member({ id: 'b', name: 'Ani Sitompul', marga: 'Sitompul', gender: 'female', isAlive: false }),
      member({ id: 'a', name: 'Budi Siregar', marga: 'Siregar' }),
      member({ id: 'c', name: 'Cici', marga: 'Ginting' }),
    ];
    const { container } = render(<FamilyTable />);
    selectRows(container, 2);

    fireEvent.click(screen.getByTestId('family-table-bulk-export'));

    expect(mockDownloadCsv).toHaveBeenCalledTimes(1);
    const [csv, fileName] = mockDownloadCsv.mock.calls[0] as [string, string];
    expect(csv.startsWith('name,nickname,marga,gender,birthDate,deathDate,birthPlace,isAlive\r\n')).toBe(true);
    expect(csv).toContain('Ani Sitompul');
    expect(csv).toContain('Budi Siregar');
    // Rows that are not selected must not be exported.
    expect(csv).not.toContain('Cici');
    expect(fileName).toMatch(/^anggota-terpilih-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(screen.getByTestId('family-table-bulk-status').textContent).toContain('Export complete');
  });

  it('case 4: a download failure is reported inline, not silently', () => {
    mockDownloadCsv.mockImplementationOnce(() => {
      throw new Error('createObjectURL is not available');
    });
    mockState.members = [member({ id: 'a', name: 'Budi Siregar' })];
    const { container } = render(<FamilyTable />);
    selectRows(container, 1);

    fireEvent.click(screen.getByTestId('family-table-bulk-export'));

    expect(screen.getByTestId('family-table-bulk-status').textContent).toContain('Export failed');
  });

  it('case 5: bulk delete asks for confirmation, calls deleteMember sequentially, then clears the selection', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    mockState.members = [
      member({ id: 'b', name: 'Ani Sitompul' }),
      member({ id: 'a', name: 'Budi Siregar' }),
    ];
    const { container } = render(<FamilyTable />);
    selectRows(container, 2);

    fireEvent.click(screen.getByTestId('family-table-bulk-delete'));

    await waitFor(() => expect(mockState.deleteMember).toHaveBeenCalledTimes(2));
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(confirmSpy.mock.calls[0][0]).toContain('2 selected members');
    expect(
      (mockState.deleteMember.mock.calls as [string][]).map((call) => call[0]).sort(),
    ).toEqual(['a', 'b']);

    // The selection is cleared: the action bar disappears, the report stays visible.
    await waitFor(() => expect(screen.queryByTestId('family-table-bulk-export')).toBeNull());
    await waitFor(() =>
      expect(screen.getByTestId('family-table-bulk-status').textContent).toContain('2 deleted, 0 failed.'),
    );
  });

  it('case 6: a rejected confirmation deletes nothing and the selection stays intact', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    mockState.members = [member({ id: 'a', name: 'Budi Siregar' })];
    const { container } = render(<FamilyTable />);
    selectRows(container, 1);

    fireEvent.click(screen.getByTestId('family-table-bulk-delete'));

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(mockState.deleteMember).not.toHaveBeenCalled();
    expect(screen.getByTestId('family-table-bulk-export')).toBeTruthy();
  });

  it('case 7: a partial failure is reported as X deleted, Y failed', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    mockState.deleteMember = vi.fn((id: string) =>
      id === 'a' ? Promise.reject(new Error('delete failed')) : Promise.resolve(),
    );
    mockState.members = [
      member({ id: 'b', name: 'Ani Sitompul' }),
      member({ id: 'a', name: 'Budi Siregar' }),
    ];
    const { container } = render(<FamilyTable />);
    selectRows(container, 2);

    fireEvent.click(screen.getByTestId('family-table-bulk-delete'));

    await waitFor(() =>
      expect(screen.getByTestId('family-table-bulk-status').textContent).toContain('1 deleted, 1 failed.'),
    );
    // The selection is still cleared even if some failed: stale selections are not allowed.
    expect(screen.queryByTestId('family-table-bulk-export')).toBeNull();
  });
});
