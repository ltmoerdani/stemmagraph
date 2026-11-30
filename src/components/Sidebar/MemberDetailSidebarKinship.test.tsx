/**
 * @vitest-environment jsdom
 *
 * Test v144-i: MemberDetailSidebarKinship, the compact kinship sidebar.
 * The useKinshipGraph hook and react-i18next are fully mocked; the test graph
 * is built via buildKinshipGraph with static deterministic data.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import {
  buildKinshipGraph,
  type ChildLink,
  type KinshipGraph,
} from '../../lib/genealogy/kinship';
import { makePartnerRelation } from '../../lib/genealogy/relationship';
import type { FamilyMember } from '../../types/family';
import { MemberDetailSidebarKinship } from './MemberDetailSidebarKinship';

const mocks = vi.hoisted(() => ({
  language: 'id' as 'id' | 'en',
  graph: null as KinshipGraph | null,
  selectedMember: null as FamilyMember | null,
}));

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
          return mocks.language;
        },
        getFixedT: (lng: string) => (key: string) => lookup(lng, key),
      },
    }),
  };
});

vi.mock('../../hooks/useKinshipGraph', () => ({
  useKinshipGraph: () => ({ graph: mocks.graph, selectedMember: mocks.selectedMember }),
}));

function makeGraph(
  ids: string[],
  children: ChildLink[] = [],
  partners: ReturnType<typeof makePartnerRelation>[] = [],
): KinshipGraph {
  return buildKinshipGraph(ids, partners, children);
}

function member(id: string): FamilyMember {
  return { id } as unknown as FamilyMember;
}

const PARENT_LINK: ChildLink[] = [
  { childId: 'anak', parentId: 'ortu', type: 'BIRTH' },
];

const TEN_CHILD_LINKS: ChildLink[] = Array.from({ length: 10 }, (_, i) => ({
  childId: `c${i}`,
  parentId: 'ortu',
  type: 'BIRTH',
}));

beforeEach(() => {
  mocks.language = 'id';
  mocks.graph = null;
  mocks.selectedMember = null;
});

afterEach(cleanup);

describe('MemberDetailSidebarKinship', () => {
  it('case 1: selectedMember null renders null', () => {
    mocks.graph = makeGraph(['anak', 'ortu'], PARENT_LINK);
    mocks.selectedMember = null;
    const { container } = render(<MemberDetailSidebarKinship />);
    expect(container.innerHTML).toBe('');
  });

  it('case 2: parent relation depth 1 locale id contains the father or mother phrase', () => {
    mocks.language = 'id';
    mocks.graph = makeGraph(['anak', 'ortu'], PARENT_LINK);
    mocks.selectedMember = member('anak');
    render(<MemberDetailSidebarKinship />);
    expect(screen.getByText('ayah atau ibu')).toBeTruthy();
    const ul = screen.getByLabelText('member-kinship');
    expect(ul.querySelectorAll('li').length).toBe(1);
  });

  it('case 3: parent relation depth 1 locale en contains the father or mother phrase', () => {
    mocks.language = 'en';
    mocks.graph = makeGraph(['anak', 'ortu'], PARENT_LINK);
    mocks.selectedMember = member('anak');
    render(<MemberDetailSidebarKinship />);
    expect(screen.getByText('father or mother')).toBeTruthy();
  });

  it('case 4: a person without relations in locale id renders the empty text', () => {
    mocks.language = 'id';
    mocks.graph = makeGraph(['solo']);
    mocks.selectedMember = member('solo');
    render(<MemberDetailSidebarKinship />);
    expect(screen.getByText('tidak ada hubungan lain')).toBeTruthy();
  });

  it('case 5: a person without relations in locale en renders the empty text', () => {
    mocks.language = 'en';
    mocks.graph = makeGraph(['solo']);
    mocks.selectedMember = member('solo');
    render(<MemberDetailSidebarKinship />);
    expect(screen.getByText('no other relationships')).toBeTruthy();
  });

  it('case 6: at most 8 li when there are more than 8 relations', () => {
    mocks.language = 'id';
    const ids = ['ortu', ...Array.from({ length: 10 }, (_, i) => `c${i}`)];
    mocks.graph = makeGraph(ids, TEN_CHILD_LINKS);
    mocks.selectedMember = member('ortu');
    render(<MemberDetailSidebarKinship />);
    const ul = screen.getByLabelText('member-kinship');
    expect(ul.querySelectorAll('li').length).toBe(8);
  });

  it('case 7: the member-kinship aria-label is present on the ul wrapper', () => {
    mocks.language = 'id';
    mocks.graph = makeGraph(['anak', 'ortu'], PARENT_LINK);
    mocks.selectedMember = member('anak');
    render(<MemberDetailSidebarKinship />);
    expect(screen.getByLabelText('member-kinship').tagName).toBe('UL');
  });

  it('case 8: re-render with the same data produces identical output', () => {
    mocks.language = 'id';
    const ids = ['ortu', ...Array.from({ length: 10 }, (_, i) => `c${i}`)];
    mocks.graph = makeGraph(ids, TEN_CHILD_LINKS);
    mocks.selectedMember = member('ortu');
    const first = render(<MemberDetailSidebarKinship />);
    const html1 = first.container.innerHTML;
    first.unmount();
    const second = render(<MemberDetailSidebarKinship />);
    expect(second.container.innerHTML).toBe(html1);
  });
});
