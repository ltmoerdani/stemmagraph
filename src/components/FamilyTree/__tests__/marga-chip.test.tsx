/**
 * @vitest-environment jsdom
 *
 * GOAL v252-iv: marga chip in search results (PM salvage).
 * The chip renders in the FamilyTable name cell and the MemberCardGrid card wrapper
 * when matchesMargaTolerant(member.marga, searchQuery) is true. The mock pattern
 * imitates search-wiring.test.tsx (v150-ii anchor).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { FamilyMember } from '../../../types/family';
import { MemberCardGrid } from '../MemberCardGrid';
import { FamilyTable } from '../FamilyTable';
import idCanvas from '../../../lib/i18n/locales/id/canvas.json';
import enCanvas from '../../../lib/i18n/locales/en/canvas.json';

const { mockState } = vi.hoisted(() => ({
  mockState: {
    members: [] as FamilyMember[],
    viewMode: { showAlive: true, showDeceased: true, selectedGeneration: null as number | null },
    searchQuery: '',
    selectedMember: null as FamilyMember | null,
  },
}));

vi.mock('../../../store/familyStore', () => ({
  useFamilyStore: (selector?: (s: unknown) => unknown) =>
    selector ? selector(mockState) : mockState,
}));

vi.mock('../GridMemberCard', () => ({
  GridMemberCard: ({ member }: { member: { id: string; name: string } }) => (
    <div data-testid={`card-${member.id}`}>{member.name}</div>
  ),
}));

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
    gender: 'male',
    isAlive: true,
    generation: 1,
    maritalStatus: 'single',
    ...partial,
  } as FamilyMember;
}

beforeEach(() => {
  mockState.members = [];
  mockState.viewMode = { showAlive: true, showDeceased: true, selectedGeneration: null };
  mockState.searchQuery = '';
  mockState.selectedMember = null;
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('marga chip v252-iv', () => {
  it('case 1: the chip renders in the table when the query matches the marga exactly', () => {
    mockState.members = [member({ id: 'a', name: 'Budi', marga: 'Perangin-angin' })];
    mockState.searchQuery = 'perangin-angin';
    const { container } = render(<FamilyTable />);
    expect(screen.getByTestId('marga-chip-a')).toBeTruthy();
    expect(container.textContent).toContain('Budi');
  });

  it('case 2: the chip renders when the query has spaces vs a hyphenated marga (tight-key layer)', () => {
    mockState.members = [member({ id: 'a', name: 'Budi', marga: 'Perangin-angin' })];
    mockState.searchQuery = 'Perangin Angin';
    render(<FamilyTable />);
    expect(screen.getByTestId('marga-chip-a')).toBeTruthy();
  });

  it('case 3: the chip does NOT render when the match is only via the name', () => {
    mockState.members = [member({ id: 'a', name: 'Budi Santoso', marga: 'Simanjuntak' })];
    mockState.searchQuery = 'budi';
    const { container } = render(<FamilyTable />);
    expect(container.textContent).toContain('Budi Santoso');
    expect(screen.queryByTestId('marga-chip-a')).toBeNull();
  });

  it('case 4: the chip does NOT render when the marga is empty even if the name matches', () => {
    // FamilyMember.marga is typed string | undefined; a DB null is
    // normalized to undefined on hydration, so the fixture uses the
    // contract shape (without marga), not null.
    mockState.members = [member({ id: 'a', name: 'Budi' })];
    mockState.searchQuery = 'budi';
    render(<FamilyTable />);
    expect(screen.queryByTestId('marga-chip-a')).toBeNull();
  });

  it('case 5: the chip renders in the card grid when the query matches the marga', () => {
    mockState.members = [member({ id: 'a', name: 'Budi', marga: 'Sembiring Meliala' })];
    mockState.searchQuery = 'sembiring';
    render(<MemberCardGrid />);
    expect(screen.getByTestId('card-a')).toBeTruthy();
    expect(screen.getByTestId('marga-chip-a')).toBeTruthy();
  });

  it('case 6: i18n parity, the table.margaChipPrefix key exists in canvas id and en', () => {
    const cek = (obj: unknown): string => {
      const marga = (obj as Record<string, Record<string, string>>).table?.margaChipPrefix;
      expect(typeof marga).toBe('string');
      return marga ?? '';
    };
    expect(cek(idCanvas).length).toBeGreaterThan(0);
    expect(cek(enCanvas).length).toBeGreaterThan(0);
    expect(cek(idCanvas)).toBe(cek(enCanvas));
  });

  it('case 7: without a query, a filled marga does not produce a chip (normal display regression)', () => {
    mockState.members = [member({ id: 'a', name: 'Budi', marga: 'Perangin-angin' })];
    mockState.searchQuery = '';
    const { container } = render(<FamilyTable />);
    expect(container.textContent).toContain('Budi');
    expect(screen.queryByTestId('marga-chip-a')).toBeNull();
  });

  it('case 8: combined marga and name matches render fully, the chip only on the marga rows', () => {
    mockState.members = [
      member({ id: 'c', name: 'Candra', marga: 'Ginting' }),
      member({ id: 'a', name: 'Andi Ginting' }),
      member({ id: 'b', name: 'Bobby', marga: 'Sembiring Meliala' }),
    ];
    mockState.searchQuery = 'ginting';
    render(<FamilyTable />);
    expect(screen.getByTestId('marga-chip-c')).toBeTruthy();
    expect(screen.queryByTestId('marga-chip-a')).toBeNull();
    expect(screen.queryByTestId('marga-chip-b')).toBeNull();
    const semua = containerText();
    expect(semua).toContain('Candra');
    expect(semua).toContain('Andi Ginting');
    expect(semua).not.toContain('Bobby');
  });
});

function containerText(): string {
  return document.body.textContent ?? '';
}

export {};
