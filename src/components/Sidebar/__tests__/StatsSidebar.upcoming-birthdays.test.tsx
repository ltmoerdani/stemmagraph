/**
 * @vitest-environment jsdom
 *
 * v276 phase ii: wiring Upcoming Birthdays into StatsSidebar.
 * StatsSidebar.age-groups.test.tsx pattern: family store mocked via vi.hoisted,
 * test i18n instance bundles both application locale JSONs, system clock
 * pinned to 2026-06-15T10:00:00Z (fake timers BEFORE render) so
 * daysUntil is deterministic. id-en key parity is still guarded
 * by locales.parity.test.ts.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import type { ReactNode } from 'react';
import type { FamilyMember, FamilyStats } from '../../../types/family';
import { StatsSidebar } from '../StatsSidebar';
import idCommon from '../../../lib/i18n/locales/id/common.json';
import enCommon from '../../../lib/i18n/locales/en/common.json';

const { mockMembers, mockStats } = vi.hoisted(() => ({
  mockMembers: { list: [] as FamilyMember[] },
  mockStats: { value: null as FamilyStats | null },
}));

vi.mock('../../../store/familyStore', () => ({
  useFamilyStore: (selector?: (s: unknown) => unknown) => {
    const state = { members: mockMembers.list, stats: mockStats.value };
    return selector ? selector(state) : state;
  },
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

function member(partial: Partial<FamilyMember> & { id: string; name: string }): FamilyMember {
  return {
    birthDate: '',
    gender: 'male',
    isAlive: true,
    generation: 1,
    maritalStatus: 'married',
    ...partial,
  } as FamilyMember;
}

function baseStats(): FamilyStats {
  return {
    totalMembers: mockMembers.list.length,
    totalGenerations: 1,
    maleCount: mockMembers.list.filter((m) => m.gender === 'male').length,
    femaleCount: mockMembers.list.filter((m) => m.gender === 'female').length,
    ageDistribution: { '0-18': 2, '19-35': 1, '36-60': 1, '60+': 0 },
    locationDistribution: { Jakarta: 1 },
  };
}

const Wrapper = ({ children }: { children: ReactNode }) => (
  <I18nextProvider i18n={testI18n}>{children}</I18nextProvider>
);

function renderSidebar(members: FamilyMember[]): void {
  mockMembers.list = members;
  mockStats.value = baseStats();
  render(<StatsSidebar />, { wrapper: Wrapper });
}

/** Combined text of an entry row (nearest flex div above the name). */
function rowValue(name: string): string {
  const row = screen.getByText(name).closest('div');
  if (!row) throw new Error(`row ${name} not found`);
  return row.textContent ?? '';
}

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date('2026-06-15T10:00:00Z'), toFake: ['Date'] });
  await testI18n.changeLanguage('id');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/* Fixture of the 30-day window against now 2026-06-15:
 * b0  2000-06-15 daysUntil 0 (today, becomes 26)
 * b1  1990-06-16 daysUntil 1 (tomorrow, becomes 36)
 * b21 1995-07-06 daysUntil 21 (becomes 31)
 * b30 1970-07-15 daysUntil 30 (enters the window, becomes 56)
 * b31 1960-07-17 daysUntil 31 (EXCLUDED)
 * d1 deceased 1980-06-20 (excluded by the living filter)
 * x1 broken birthDate (ignored by the module) */
const FIXTURE: FamilyMember[] = [
  member({ id: 'b21', name: 'Candra Dua Puluh Satu', birthDate: '1995-07-06' }),
  member({ id: 'b0', name: 'Budi Nol', birthDate: '2000-06-15' }),
  member({ id: 'b30', name: 'Sinta Tiga Puluh', birthDate: '1970-07-15', gender: 'female' }),
  member({ id: 'b1', name: 'Andi Satu', birthDate: '1990-06-16' }),
  member({ id: 'b31', name: 'Dedi Luar Jendela', birthDate: '1960-07-17' }),
  member({
    id: 'd1',
    name: 'Almarhum Juni',
    birthDate: '1980-06-20',
    deathDate: '2024-06-20',
    isAlive: false,
  }),
  member({ id: 'x1', name: 'Tanpa Tanggal', birthDate: 'bukan-tanggal' }),
];

describe('StatsSidebar Upcoming Birthdays wiring v276-ii', () => {
  it('renders the section after Age Groups PBB and before Age Distribution', () => {
    renderSidebar(FIXTURE);
    const judul = screen.getByText('Ulang Tahun Terdekat');
    const ageGroups = screen.getByText('Kelompok Umur PBB');
    const ageDist = screen.getByText('Age Distribution');
    const setelahGroups =
      ageGroups.compareDocumentPosition(judul) & Node.DOCUMENT_POSITION_FOLLOWING;
    const sebelumDist =
      judul.compareDocumentPosition(ageDist) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(setelahGroups).toBeTruthy();
    expect(sebelumDist).toBeTruthy();
  });

  it('ascending daysUntil: b0, b1, b21, b30; b31 and deceased and broken are excluded', () => {
    renderSidebar(FIXTURE);
    for (const nama of ['Budi Nol', 'Andi Satu', 'Candra Dua Puluh Satu', 'Sinta Tiga Puluh']) {
      expect(screen.getByText(nama)).toBeTruthy();
    }
    expect(screen.queryByText('Dedi Luar Jendela')).toBeNull();
    expect(screen.queryByText('Almarhum Juni')).toBeNull();
    expect(screen.queryByText('Tanpa Tanggal')).toBeNull();
    const semua = ['Budi Nol', 'Andi Satu', 'Candra Dua Puluh Satu', 'Sinta Tiga Puluh'].map(
      (nama) => rowValue(nama),
    );
    const angka = semua.map((t) => {
      const m = /([0-9]+) hari lagi/.exec(t);
      return m ? Number(m[1]) : /Hari ini/.test(t) ? 0 : /Besok/.test(t) ? 1 : NaN;
    });
    expect(angka).toEqual([0, 1, 21, 30]);
  });

  it('today boundary: the Today label and the 26th birthday', () => {
    renderSidebar([member({ id: 'b0', name: 'Budi Nol', birthDate: '2000-06-15' })]);
    const baris = rowValue('Budi Nol');
    expect(baris).toContain('Hari ini');
    expect(baris).toContain('Ulang tahun ke-26');
  });

  it('30-day boundary enters the window with the in 30 days label', () => {
    renderSidebar([member({ id: 'b30', name: 'Sinta Tiga Puluh', birthDate: '1970-07-15' })]);
    expect(rowValue('Sinta Tiga Puluh')).toContain('30 hari lagi');
  });

  it('31-day boundary is excluded so the empty section does not render', () => {
    renderSidebar([member({ id: 'b31', name: 'Dedi Luar Jendela', birthDate: '1960-07-17' })]);
    expect(screen.queryByText('Ulang Tahun Terdekat')).toBeNull();
  });

  it('Feb 29 is observed on Mar 1 in a non-leap year', () => {
    vi.setSystemTime(new Date('2027-02-25T10:00:00Z'));
    renderSidebar([member({ id: 'k29', name: 'Kabisat Dua Sembilan', birthDate: '2000-02-29' })]);
    const baris = rowValue('Kabisat Dua Sembilan');
    expect(baris).toContain('1 Mar');
    expect(baris).toContain('4 hari lagi');
  });

  it('tomorrow label and local id date format', () => {
    renderSidebar([member({ id: 'b1', name: 'Andi Satu', birthDate: '1990-06-16' })]);
    const baris = rowValue('Andi Satu');
    expect(baris).toContain('Besok');
    expect(baris).toContain('16 Jun');
    expect(baris).not.toContain('1990-06-16');
  });

  it('label en via changeLanguage: Today dan days away plural', async () => {
    await testI18n.changeLanguage('en');
    renderSidebar(FIXTURE);
    expect(screen.getByText('Upcoming Birthdays')).toBeTruthy();
    expect(rowValue('Budi Nol')).toContain('Today');
    expect(rowValue('Andi Satu')).toContain('Tomorrow');
    expect(rowValue('Candra Dua Puluh Satu')).toContain('21 days away');
    expect(rowValue('Sinta Tiga Puluh')).toContain('30 days away');
    expect(rowValue('Budi Nol')).toContain('Turning 26');
  });

  it('deceased members never enter the list even if their birthday is near', () => {
    renderSidebar([
      member({
        id: 'd2',
        name: 'Almarhum Dekat',
        birthDate: '1980-06-20',
        deathDate: '2024-06-20',
        isAlive: false,
      }),
    ]);
    expect(screen.queryByText('Ulang Tahun Terdekat')).toBeNull();
  });

  it('a broken birthDate is ignored without errors and the empty section does not render', () => {
    renderSidebar([member({ id: 'x1', name: 'Tanpa Tanggal', birthDate: 'bukan-tanggal' })]);
    expect(screen.queryByText('Ulang Tahun Terdekat')).toBeNull();
  });

  it('anti-regression: the Age Groups PBB section still renders with the full fixture', () => {
    renderSidebar(FIXTURE);
    expect(screen.getByText('Kelompok Umur PBB')).toBeTruthy();
  });

  it('numeric count renders as a number, not an i18n placeholder', () => {
    renderSidebar([member({ id: 'b21', name: 'Candra Dua Puluh Satu', birthDate: '1995-07-06' })]);
    const baris = rowValue('Candra Dua Puluh Satu');
    expect(baris).toContain('21 hari lagi');
    expect(baris).not.toContain('{{count}}');
  });
});
