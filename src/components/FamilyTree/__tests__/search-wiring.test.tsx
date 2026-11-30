/**
 * @vitest-environment jsdom
 *
 * GOAL v150-ii: wiring the components to the search-filter engine phase i.
 * The mock pattern imitates DedupReviewMount.test.tsx: useFamilyStore via vi.mock
 * with fixture state, the component tested as a store-to-engine bridge.
 * Cases 2 to 4 lock the engine's structured options (birthPlace, gender,
 * generation) that the wiring contract is built on.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { FamilyMember } from '../../../types/family';
import { applySearchFilter, type SearchMember } from '../../../lib/genealogy/search-filter';
import { MemberCardGrid } from '../MemberCardGrid';
import { FamilyTable } from '../FamilyTable';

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

function searchMember(partial: Partial<SearchMember> & { id: string; name: string }): SearchMember {
  return {
    gender: 'M',
    generation: 1,
    ...partial,
  };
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

describe('search wiring v150-ii', () => {
  it('case 1 (grid wiring): a matching name query shows only the matching members', () => {
    mockState.members = [
      member({ id: 'a', name: 'Budi Santoso' }),
      member({ id: 'b', name: 'Andi Wijaya' }),
    ];
    mockState.searchQuery = 'budi';
    render(<MemberCardGrid />);
    expect(screen.getByTestId('card-a')).toBeTruthy();
    expect(screen.queryByTestId('card-b')).toBeNull();
  });

  it('case 2 (engine): the birthPlace option matches a case-insensitive substring', () => {
    const members = [
      searchMember({ id: 'a', name: 'Budi', birthPlace: 'Bandung, Jawa Barat' }),
      searchMember({ id: 'b', name: 'Andi', birthPlace: 'Surabaya, Jawa Timur' }),
    ];
    const hasil = applySearchFilter(members, '', { birthPlace: 'bandung' });
    expect(hasil.map((m) => m.id)).toEqual(['a']);
  });

  it('case 3 (engine): the gender option filters on an exact gender match', () => {
    const members = [
      searchMember({ id: 'a', name: 'Budi', gender: 'M' }),
      searchMember({ id: 'b', name: 'Sari', gender: 'F' }),
    ];
    const hasil = applySearchFilter(members, '', { gender: 'F' });
    expect(hasil.map((m) => m.id)).toEqual(['b']);
  });

  it('case 4 (engine): the generation option filters on an exact generation number', () => {
    const members = [
      searchMember({ id: 'a', name: 'Budi', generation: 1 }),
      searchMember({ id: 'b', name: 'Andi', generation: 2 }),
    ];
    const hasil = applySearchFilter(members, '', { generation: 2 });
    expect(hasil.map((m) => m.id)).toEqual(['b']);
  });

  it('case 5 (grid wiring): showAlive derives isAlive from deathDate', () => {
    mockState.members = [
      member({ id: 'a', name: 'Budi Santoso' }),
      member({ id: 'b', name: 'Andi Wijaya', deathDate: '2020-01-01', isAlive: false }),
    ];
    mockState.viewMode = { showAlive: true, showDeceased: false, selectedGeneration: null };
    render(<MemberCardGrid />);
    expect(screen.getByTestId('card-a')).toBeTruthy();
    expect(screen.queryByTestId('card-b')).toBeNull();
  });

  it('case 6 (grid wiring): show all produces a deterministic order (name asc)', () => {
    mockState.members = [
      member({ id: 'c', name: 'Candra' }),
      member({ id: 'a', name: 'Andi' }),
      member({ id: 'b', name: 'Budi' }),
    ];
    render(<MemberCardGrid />);
    const urutan = screen
      .getAllByTestId(/^card-/)
      .map((node) => node.getAttribute('data-testid'));
    expect(urutan).toEqual(['card-a', 'card-b', 'card-c']);
  });

  it('case 7 (table wiring): a name query shows only the matching rows', () => {
    mockState.members = [
      member({ id: 'a', name: 'Budi Santoso' }),
      member({ id: 'b', name: 'Andi Wijaya' }),
    ];
    mockState.searchQuery = 'budi';
    const { container } = render(<FamilyTable />);
    // The name is split into mark elements by the highlight, assertion via textContent.
    expect(container.textContent).toContain('Budi Santoso');
    expect(container.textContent).not.toContain('Andi Wijaya');
  });
});
