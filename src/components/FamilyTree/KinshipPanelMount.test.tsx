/**
 * @vitest-environment jsdom
 *
 * GOAL v141-i: mount KinshipPanel into the family store.
 * useFamilyStore is mocked via vi.mock with fixture state so the
 * component is tested as a pure store-to-panel bridge. The render pattern
 * follows KinshipPanel.test.tsx: the graph goes through buildKinshipGraph,
 * react-i18next is mocked minimally to pick the id/en locale.
 *
 * GOAL v143-ii: the mount delegates graph building to the
 * useKinshipGraph hook. The new cases verify the delegation via an override
 * hook (importOriginal) without changing the render behavior assertions.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { FamilyMember } from '../../types/family';
import type { MemberRelationship } from '../../lib/adapters';
import { buildKinshipGraph } from '../../lib/genealogy/kinship';
import { makePartnerRelation } from '../../lib/genealogy/relationship';
import { KinshipPanelMount } from './KinshipPanelMount';

interface FixtureState {
  members: FamilyMember[];
  relationships: MemberRelationship[];
  selectedMember: FamilyMember | null;
}

const { mockState, hookOverride } = vi.hoisted(() => ({
  mockState: {
    language: 'id',
    state: {
      members: [],
      relationships: [],
      selectedMember: null,
    } as unknown as Record<string, unknown>,
  },
  hookOverride: {
    value: null as null | {
      graph: ReturnType<typeof buildKinshipGraph>;
      selectedMember: FamilyMember | null;
    },
  },
}));

vi.mock('../../store/familyStore', () => ({
  useFamilyStore: (sel: (s: FixtureState) => unknown) =>
    sel(mockState.state as unknown as FixtureState),
}));

vi.mock('../../hooks/useKinshipGraph', async (importOriginal) => {
  const actual = await importOriginal<
    typeof import('../../hooks/useKinshipGraph')
  >();
  return {
    useKinshipGraph: () =>
      hookOverride.value ?? actual.useKinshipGraph(),
  };
});

vi.mock('react-i18next', async () => {
  const common = {
    id: (await import('../../lib/i18n/locales/id/common.json')).default,
    en: (await import('../../lib/i18n/locales/en/common.json')).default,
  } as Record<string, Record<string, unknown>>;
  const lookup = (lng: string, key: string): string => {
    let node: unknown = common[lng.startsWith('en') ? 'en' : 'id'];
    for (const part of key.split('.')) {
      node = (node as Record<string, unknown> | undefined)?.[part];
    }
    return typeof node === 'string' ? node : key;
  };
  return {
    useTranslation: () => ({
      i18n: {
        get language() {
          return mockState.language;
        },
        getFixedT: (lng: string) => (key: string) => lookup(lng, key),
      },
    }),
  };
});

function member(id: string, name: string): FamilyMember {
  return { id, name } as unknown as FamilyMember;
}

function rel(
  id: string,
  memberId: string,
  relatedId: string,
  type: MemberRelationship['type'],
): MemberRelationship {
  return { id, treeId: 't1', memberId, relatedId, type };
}

function setState(
  members: FamilyMember[],
  relationships: MemberRelationship[],
  selectedMember: FamilyMember | null,
): void {
  mockState.state = { members, relationships, selectedMember };
}

beforeEach(() => {
  mockState.language = 'id';
  hookOverride.value = null;
});

afterEach(cleanup);

describe('KinshipPanelMount', () => {
  it('renders null without selectedMember', () => {
    const A = member('A', 'Andi');
    setState([A], [], null);
    const { container } = render(<KinshipPanelMount />);
    expect(container.innerHTML).toBe('');
  });

  it('renders the panel for a selectedMember with the spouse label (id)', () => {
    const A = member('A', 'Andi');
    const B = member('B', 'Budi');
    setState([A, B], [rel('r1', 'A', 'B', 'spouse')], A);
    render(<KinshipPanelMount />);
    expect(screen.getByLabelText('kinship')).toBeTruthy();
    expect(screen.getByText(/^pasangan/)).toBeTruthy();
  });

  it('a double spouse renders two spouse rows', () => {
    const A = member('A', 'Andi');
    const B = member('B', 'Budi');
    const C = member('C', 'Citra');
    setState(
      [A, B, C],
      [rel('r1', 'A', 'B', 'spouse'), rel('r2', 'A', 'C', 'spouse')],
      A,
    );
    render(<KinshipPanelMount />);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getAllByText(/^pasangan/)).toHaveLength(2);
  });

  it('parent rel: the child sees the parent label', () => {
    const P = member('P', 'Pak Botak');
    const C = member('C', 'Cici');
    setState([P, C], [rel('r1', 'P', 'C', 'parent')], C);
    render(<KinshipPanelMount />);
    expect(screen.getByText(/^orang tua/)).toBeTruthy();
  });

  it('parent rel: the parent sees the child label', () => {
    const P = member('P', 'Pak Botak');
    const C = member('C', 'Cici');
    setState([P, C], [rel('r1', 'P', 'C', 'parent')], P);
    render(<KinshipPanelMount />);
    expect(screen.getByText(/^anak/)).toBeTruthy();
  });

  it('getPersonName uses the member name from the store', () => {
    const A = member('A', 'Andi');
    const B = member('B', 'Budi Santoso');
    setState([A, B], [rel('r1', 'A', 'B', 'spouse')], A);
    render(<KinshipPanelMount />);
    expect(screen.getByText('Budi Santoso')).toBeTruthy();
  });

  it('an empty graph without relations does not crash', () => {
    const X = member('X', 'Xena');
    setState([X], [], X);
    render(<KinshipPanelMount />);
    expect(screen.getByText('tidak ada hubungan lain')).toBeTruthy();
  });

  it('locale en yields the english label', () => {
    mockState.language = 'en';
    const A = member('A', 'Andi');
    const B = member('B', 'Budi');
    setState([A, B], [rel('r1', 'A', 'B', 'spouse')], A);
    render(<KinshipPanelMount />);
    expect(screen.getByText(/^spouse/)).toBeTruthy();
  });

  it('siblings render for children sharing a parent', () => {
    const P = member('P', 'Pak Botak');
    const C1 = member('C1', 'Cici');
    const C2 = member('C2', 'Coco');
    setState(
      [P, C1, C2],
      [rel('r1', 'P', 'C1', 'parent'), rel('r2', 'P', 'C2', 'parent')],
      C1,
    );
    render(<KinshipPanelMount />);
    expect(screen.getByText(/^saudara/)).toBeTruthy();
    expect(screen.getByText('Coco')).toBeTruthy();
  });

  it('hook delegation: the graph from useKinshipGraph is used by the panel (v143-ii)', () => {
    const A = member('A', 'Andi');
    const B = member('B', 'Budi');
    const graph = buildKinshipGraph(
      ['A', 'B'],
      [makePartnerRelation('A', 'B')],
      [],
    );
    setState([A, B], [], A);
    hookOverride.value = { graph, selectedMember: A };
    render(<KinshipPanelMount />);
    expect(screen.getByLabelText('kinship')).toBeTruthy();
    expect(screen.getByText('Budi')).toBeTruthy();
    expect(screen.getByText(/^pasangan/)).toBeTruthy();
  });

  it('hook delegation: selectedMember from the hook becomes the panel fromId (v143-ii)', () => {
    const A = member('A', 'Andi');
    const B = member('B', 'Budi');
    const graph = buildKinshipGraph(
      ['A', 'B'],
      [makePartnerRelation('A', 'B')],
      [],
    );
    setState([A, B], [], B);
    hookOverride.value = { graph, selectedMember: B };
    render(<KinshipPanelMount />);
    expect(screen.getByText('Andi')).toBeTruthy();
    expect(screen.getByText(/^pasangan/)).toBeTruthy();
  });
});
