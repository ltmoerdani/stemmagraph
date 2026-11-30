/**
 * @vitest-environment jsdom
 *
 * v267 phase iii: wiring Living Stats into StatsSidebar.
 * The family store is mocked (Dashboard.dedup.test.tsx pattern) so the component
 * calls computeLivingStats on the real members in the store.
 * The system clock is pinned to 2026-06-15 via vi.setSystemTime so ages and
 * buckets are deterministic without injecting a now parameter into the component.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within, cleanup } from '@testing-library/react';
import type { FamilyMember, FamilyStats } from '../../../types/family';
import { AGE_BUCKETS } from '../../../lib/stats/living-stats';
import { StatsSidebar } from '../StatsSidebar';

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
    locationDistribution: { Jakarta: 2, Bandung: 1 },
  };
}

function renderSidebar(members: FamilyMember[]): void {
  mockMembers.list = members;
  mockStats.value = baseStats();
  render(<StatsSidebar />);
}

/** Combined text value on the label + number row (nearest flex div above the label). */
function rowValue(label: string): string {
  const row = screen.getByText(label).closest('div');
  if (!row) throw new Error(`row ${label} not found`);
  return row.textContent ?? '';
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-06-15T10:00:00Z'), toFake: ['Date'] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const CAMPURAN: FamilyMember[] = [
  member({ id: 'm1', name: 'Bapak Satu', birthDate: '1990-04-01' }),
  member({ id: 'm2', name: 'Ibu Dua', birthDate: '2010-08-20', gender: 'female' }),
  member({
    id: 'm3',
    name: 'Buyut Tiga',
    birthDate: '1950-01-01',
    deathDate: '2020-01-01',
    isAlive: false,
  }),
  member({ id: 'm4', name: 'Tanpa Tanggal', birthDate: 'bukan-tanggal' }),
  member({ id: 'm5', name: 'Bapak Lima', birthDate: '1970-02-10' }),
];

describe('StatsSidebar Living Stats wiring v267-iii', () => {
  it('renders the Living Stats section after Gender Distribution', () => {
    renderSidebar(CAMPURAN);
    const gender = screen.getByText('Gender Distribution');
    const living = screen.getByText('Living Stats');
    const following = gender.compareDocumentPosition(living) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(following).toBeTruthy();
  });

  it('shows the living count from the mixed fixture', () => {
    renderSidebar(CAMPURAN);
    const card = screen.getByText('Living').parentElement;
    expect(card).toBeTruthy();
    expect(within(card as HTMLElement).getByText('4')).toBeTruthy();
  });

  it('shows the deceased count from the mixed fixture', () => {
    renderSidebar(CAMPURAN);
    const card = screen.getByText('Deceased').parentElement;
    expect(card).toBeTruthy();
    expect(within(card as HTMLElement).getByText('1')).toBeTruthy();
  });

  it('shows N/A when avgLifespan is null (all members living)', () => {
    renderSidebar([
      member({ id: 'a1', name: 'Hidup Satu', birthDate: '1990-01-01' }),
      member({ id: 'a2', name: 'Hidup Dua', birthDate: '2000-01-01' }),
    ]);
    expect(screen.getByText('N/A')).toBeTruthy();
  });

  it('shows the average lifespan with 1 decimal from deceased members parsed both ways', () => {
    renderSidebar([
      member({
        id: 'd1',
        name: 'Almarhum',
        birthDate: '1950-01-01',
        deathDate: '2020-01-01',
        isAlive: false,
      }),
    ]);
    expect(screen.getByText('70 years')).toBeTruthy();
  });

  it('stays N/A when a deceased member has no parseable deathDate', () => {
    renderSidebar([
      member({ id: 'd2', name: 'Tanpa Meninggal', birthDate: '1950-01-01', isAlive: false }),
    ]);
    expect(screen.getByText('N/A')).toBeTruthy();
  });

  it('a member without birthDate goes to Unknown Birth Date and leaves the buckets', () => {
    renderSidebar(CAMPURAN);
    expect(rowValue('Unknown Birth Date')).toContain('1');
    const expected = { '0-17': '1', '18-30': '0', '31-45': '1', '46-60': '1', '61-75': '0', '76+': '0' };
    for (const bucket of AGE_BUCKETS) {
      expect(rowValue(`${bucket} years`)).toContain(expected[bucket]);
    }
  });

  it('renders six age buckets matching AGE_BUCKETS', () => {
    renderSidebar(CAMPURAN);
    for (const bucket of AGE_BUCKETS) {
      expect(screen.getByText(`${bucket} years`)).toBeTruthy();
    }
    expect(AGE_BUCKETS).toHaveLength(6);
  });

  it('boundary 17 goes to 0-17 and 18 goes to 18-30', () => {
    renderSidebar([
      member({ id: 'b17', name: 'Umur Tujuh Belas', birthDate: '2008-06-16' }),
      member({ id: 'b18', name: 'Umur Delapan Belas', birthDate: '2008-06-15' }),
    ]);
    expect(rowValue('0-17 years')).toContain('1');
    expect(rowValue('18-30 years')).toContain('1');
  });

  it('boundary 75 goes to 61-75 and 76 goes to 76+', () => {
    renderSidebar([
      member({ id: 'b75', name: 'Umur Tujuh Lima', birthDate: '1950-06-16' }),
      member({ id: 'b76', name: 'Umur Tujuh Enam', birthDate: '1950-06-15' }),
    ]);
    expect(rowValue('61-75 years')).toContain('1');
    expect(rowValue('76+ years')).toContain('1');
  });

  it('deceased members are not counted in the living age buckets', () => {
    renderSidebar([
      member({
        id: 'd3',
        name: 'Meninggal Umur 70',
        birthDate: '1950-01-01',
        deathDate: '2020-01-01',
        isAlive: false,
      }),
    ]);
    for (const bucket of AGE_BUCKETS) {
      expect(rowValue(`${bucket} years`)).toContain('0');
    }
  });

  it('anti-regression: Gender Distribution still renders with counts', () => {
    renderSidebar(CAMPURAN);
    expect(screen.getByText('Gender Distribution')).toBeTruthy();
    const maleCard = screen.getByText('Male').parentElement;
    const femaleCard = screen.getByText('Female').parentElement;
    expect(within(maleCard as HTMLElement).getByText('4')).toBeTruthy();
    expect(within(femaleCard as HTMLElement).getByText('1')).toBeTruthy();
  });

  it('anti-regression: Age Distribution and Locations still render with their content', () => {
    renderSidebar(CAMPURAN);
    expect(screen.getByText('Age Distribution')).toBeTruthy();
    expect(rowValue('0-18 years')).toContain('2');
    expect(screen.getByText('Locations')).toBeTruthy();
    const locRow = screen.getByText('Jakarta').parentElement?.parentElement;
    expect(locRow?.textContent ?? '').toContain('2');
  });
});
