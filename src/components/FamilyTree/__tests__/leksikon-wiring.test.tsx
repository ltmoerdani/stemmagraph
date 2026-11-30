/**
 * @vitest-environment jsdom
 *
 * GOAL v249-i: wiring the UI components (MemberCardGrid, FamilyTable) to the
 * leksikon-search-bridge (searchMembersWithLeksikon replacing
 * searchWithAliases). The mock pattern imitates search-wiring.test.tsx: fixture
 * state via vi.hoisted, GridMemberCard mocked, react-i18next stubbed,
 * jsdom environment. The direct bridge cases lock the expansion and
 * dedup-by-id contract that the wiring is built on.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { FamilyMember } from '../../../types/family';
import {
  searchMembersWithLeksikon,
  expandQueryWithLeksikon,
} from '../../../lib/genealogy/leksikon-search-bridge';
import type { SearchMember } from '../../../lib/genealogy/search-filter';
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

describe('leksikon wiring v249-i', () => {
  it('case 1 (bridge): expandQueryWithLeksikon puts the original query at index 0 then the entry lemma and aliases', () => {
    const terms = expandQueryWithLeksikon('eik simawangon');
    expect(terms[0]).toBe('eik simawangon');
    expect(terms).toContain('Kali Lumut');
    expect(terms.length).toBeGreaterThanOrEqual(2);
  });

  it('case 2 (bridge): an empty query produces an empty expansion', () => {
    expect(expandQueryWithLeksikon('')).toEqual([]);
    expect(expandQueryWithLeksikon('   ')).toEqual([]);
  });

  it('case 3 (bridge): an unrecognized query produces only the original query', () => {
    expect(expandQueryWithLeksikon('zzqq')).toEqual(['zzqq']);
  });

  it('case 4 (bridge): dedup by id when a member matches both the original query and the lemma form', () => {
    const members = [
      searchMember({ id: 'a', name: 'Kali Lumut', birthPlace: 'Eik Simawangon' }),
      searchMember({ id: 'b', name: 'Andi' }),
    ];
    const hasil = searchMembersWithLeksikon(members, 'eik simawangon');
    expect(hasil.map((m) => m.id)).toEqual(['a']);
  });

  it('case 5 (grid wiring): a lexicon alias query shows the member with the lemma entry', () => {
    mockState.members = [
      member({ id: 'a', name: 'Kali Lumut' }),
      member({ id: 'b', name: 'Andi Wijaya' }),
    ];
    mockState.searchQuery = 'Eik Simawangon';
    render(<MemberCardGrid />);
    expect(screen.getByTestId('card-a')).toBeTruthy();
    expect(screen.queryByTestId('card-b')).toBeNull();
  });

  it('case 6 (grid wiring): the pre-1947 spelling Loemoet still finds the Kali Lumut lemma member', () => {
    mockState.members = [
      member({ id: 'a', name: 'Kali Lumut' }),
      member({ id: 'b', name: 'Budi Santoso' }),
    ];
    mockState.searchQuery = 'Loemoet';
    render(<MemberCardGrid />);
    expect(screen.getByTestId('card-a')).toBeTruthy();
    expect(screen.queryByTestId('card-b')).toBeNull();
  });

  it('case 7 (grid wiring): an unrecognized query falls back to plain substring search', () => {
    mockState.members = [
      member({ id: 'a', name: 'Zulkarnain' }),
      member({ id: 'b', name: 'Andi Wijaya' }),
    ];
    mockState.searchQuery = 'zul';
    render(<MemberCardGrid />);
    expect(screen.getByTestId('card-a')).toBeTruthy();
    expect(screen.queryByTestId('card-b')).toBeNull();
  });

  it('case 8 (grid wiring): an empty query shows every member', () => {
    mockState.members = [
      member({ id: 'a', name: 'Kali Lumut' }),
      member({ id: 'b', name: 'Andi Wijaya' }),
    ];
    render(<MemberCardGrid />);
    expect(screen.getByTestId('card-a')).toBeTruthy();
    expect(screen.getByTestId('card-b')).toBeTruthy();
  });

  it('case 9 (grid wiring): lexicon expansion does not bypass the showDeceased false filter', () => {
    mockState.members = [
      member({ id: 'a', name: 'Kali Lumut' }),
      member({ id: 'b', name: 'Eik Simawangon', deathDate: '2020-01-01', isAlive: false }),
    ];
    mockState.searchQuery = 'Eik Simawangon';
    mockState.viewMode = { showAlive: true, showDeceased: false, selectedGeneration: null };
    render(<MemberCardGrid />);
    // a shows up through alias expansion to the lemma, b matches the original query but is already deceased.
    expect(screen.getByTestId('card-a')).toBeTruthy();
    expect(screen.queryByTestId('card-b')).toBeNull();
  });

  it('case 10 (grid wiring): a member with the lemma in the nickname is found through the alias', () => {
    mockState.members = [
      member({ id: 'a', name: 'Budi Santoso', nickname: 'Kali Lumut' }),
      member({ id: 'b', name: 'Andi Wijaya' }),
    ];
    mockState.searchQuery = 'Eik Simawangon';
    render(<MemberCardGrid />);
    expect(screen.getByTestId('card-a')).toBeTruthy();
    expect(screen.queryByTestId('card-b')).toBeNull();
  });

  it('case 11 (table wiring): a lexicon alias query shows the lemma row and hides the others', () => {
    mockState.members = [
      member({ id: 'a', name: 'Kali Lumut' }),
      member({ id: 'b', name: 'Andi Wijaya' }),
    ];
    mockState.searchQuery = 'Eik Simawangon';
    const { container } = render(<FamilyTable />);
    expect(container.textContent).toContain('Kali Lumut');
    expect(container.textContent).not.toContain('Andi Wijaya');
  });

  it('case 12 (table wiring): the lemma query empung finds the member named Empung', () => {
    mockState.members = [
      member({ id: 'a', name: 'Empung Sitompul' }),
      member({ id: 'b', name: 'Andi Wijaya' }),
    ];
    mockState.searchQuery = 'empung';
    const { container } = render(<FamilyTable />);
    expect(container.textContent).toContain('Empung Sitompul');
    expect(container.textContent).not.toContain('Andi Wijaya');
  });

  it('case 13 (table wiring): an empty query shows every row', () => {
    mockState.members = [
      member({ id: 'a', name: 'Kali Lumut' }),
      member({ id: 'b', name: 'Andi Wijaya' }),
    ];
    const { container } = render(<FamilyTable />);
    expect(container.textContent).toContain('Kali Lumut');
    expect(container.textContent).toContain('Andi Wijaya');
  });
});
