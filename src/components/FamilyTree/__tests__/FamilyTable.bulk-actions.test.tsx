/**
 * @vitest-environment jsdom
 *
 * GOAL v479-bulk: bar aksi massal FamilyTable sebelumnya inert (tombol tanpa
 * onClick). Test ini mengunci kontrak baru: Ekspor CSV klien-side (unduhan
 * di-stub, isi CSV tetap asli dari toCsv) dan Hapus massal berurutan dengan
 * konfirmasi plus laporan inline "X dihapus, Y gagal". Pola mock meniru
 * marga-chip.test.tsx (state fixture via vi.hoisted, react-i18next di-stub).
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

// Hanya unduhan yang di-stub; toCsv asli dipakai agar isi CSV ikut terkunci.
vi.mock('../bulk-actions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../bulk-actions')>();
  return { ...actual, downloadCsv: mockDownloadCsv };
});

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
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

/** Klik checkbox baris ke-1..n (checkbox header tidak ikut terpilih). */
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
  it('kasus 1: bar aksi hanya muncul setelah ada baris dipilih', () => {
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

  it('kasus 2: tombol tanpa backend (Kirim Pesan, Grup) sudah tidak dirender', () => {
    mockState.members = [member({ id: 'a', name: 'Budi Siregar' })];
    const { container } = render(<FamilyTable />);
    selectRows(container, 1);

    expect(screen.queryByText('Kirim Pesan')).toBeNull();
    expect(screen.queryByText('Grup')).toBeNull();
    // Hanya dua aksi massal tersisa: ekspor dan hapus.
    const actionsContainer = screen.getByTestId('family-table-bulk-export').parentElement;
    expect(actionsContainer?.querySelectorAll('button')).toHaveLength(2);
  });

  it('kasus 3: ekspor mengunduh CSV berisi anggota terpilih', () => {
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
    // Baris yang tidak dipilih tidak boleh ikut terekspor.
    expect(csv).not.toContain('Cici');
    expect(fileName).toMatch(/^anggota-terpilih-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(screen.getByTestId('family-table-bulk-status').textContent).toContain('Ekspor selesai');
  });

  it('kasus 4: kegagalan unduhan dilaporkan inline, bukan diam', () => {
    mockDownloadCsv.mockImplementationOnce(() => {
      throw new Error('createObjectURL tidak tersedia');
    });
    mockState.members = [member({ id: 'a', name: 'Budi Siregar' })];
    const { container } = render(<FamilyTable />);
    selectRows(container, 1);

    fireEvent.click(screen.getByTestId('family-table-bulk-export'));

    expect(screen.getByTestId('family-table-bulk-status').textContent).toContain('Ekspor gagal');
  });

  it('kasus 5: hapus massal minta konfirmasi, panggil deleteMember berurutan, lalu bersihkan seleksi', async () => {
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
    expect(confirmSpy.mock.calls[0][0]).toContain('2 anggota');
    expect(
      (mockState.deleteMember.mock.calls as [string][]).map((call) => call[0]).sort(),
    ).toEqual(['a', 'b']);

    // Seleksi dibersihkan: bar aksi hilang, laporan tetap tampil.
    await waitFor(() => expect(screen.queryByTestId('family-table-bulk-export')).toBeNull());
    await waitFor(() =>
      expect(screen.getByTestId('family-table-bulk-status').textContent).toContain('2 dihapus, 0 gagal.'),
    );
  });

  it('kasus 6: konfirmasi ditolak tidak menghapus apa pun dan seleksi tetap utuh', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    mockState.members = [member({ id: 'a', name: 'Budi Siregar' })];
    const { container } = render(<FamilyTable />);
    selectRows(container, 1);

    fireEvent.click(screen.getByTestId('family-table-bulk-delete'));

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(mockState.deleteMember).not.toHaveBeenCalled();
    expect(screen.getByTestId('family-table-bulk-export')).toBeTruthy();
  });

  it('kasus 7: kegagalan sebagian dilaporkan sebagai X dihapus, Y gagal', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    mockState.deleteMember = vi.fn((id: string) =>
      id === 'a' ? Promise.reject(new Error('gagal hapus')) : Promise.resolve(),
    );
    mockState.members = [
      member({ id: 'b', name: 'Ani Sitompul' }),
      member({ id: 'a', name: 'Budi Siregar' }),
    ];
    const { container } = render(<FamilyTable />);
    selectRows(container, 2);

    fireEvent.click(screen.getByTestId('family-table-bulk-delete'));

    await waitFor(() =>
      expect(screen.getByTestId('family-table-bulk-status').textContent).toContain('1 dihapus, 1 gagal.'),
    );
    // Seleksi tetap dibersihkan walau ada yang gagal: tidak boleh ada pilihan basi.
    expect(screen.queryByTestId('family-table-bulk-export')).toBeNull();
  });
});
