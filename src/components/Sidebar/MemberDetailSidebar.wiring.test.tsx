/**
 * @vitest-environment jsdom
 *
 * Wiring test v144-ii: MemberDetailSidebar renders MemberDetailSidebarKinship.
 * The familyStore store, the useKinshipGraph hook, react-i18next, and UnifiedMemberModal
 * are fully mocked; the test graph is built via a static deterministic buildKinshipGraph.
 * Functional assertions only, no layout class assertions so it survives refactors.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import {
  buildKinshipGraph,
  type ChildLink,
  type KinshipGraph,
} from '../../lib/genealogy/kinship';
import type { FamilyMember } from '../../types/family';
import { MemberDetailSidebar } from './MemberDetailSidebar';

const mocks = vi.hoisted(() => ({
  language: 'id' as 'id' | 'en',
  graph: null as KinshipGraph | null,
  hookMember: null as FamilyMember | null,
  storeMember: null as FamilyMember | null,
  setSelectedMember: vi.fn(),
  updateMember: vi.fn(),
  members: [] as FamilyMember[],
}));

// Harness: the sidebar renders child components that use `t` (MemberPhotoControls,
// CommentsSection); `i18n.language` is still provided because
// MemberDetailSidebarKinship picks phrases via the active language.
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
      t: (key: string) => key,
    }),
  };
});

vi.mock('../../hooks/useKinshipGraph', () => ({
  useKinshipGraph: () => ({ graph: mocks.graph, selectedMember: mocks.hookMember }),
}));

// Harness: MemberDetailSidebar uses the store without a selector while
// AssociationEditor uses the `s.members` selector; the mock must honor
// both shapes so the state read by child components is consistent.
vi.mock('../../store/familyStore', () => ({
  useFamilyStore: (selector?: (s: unknown) => unknown) => {
    const state = {
      selectedMember: mocks.storeMember,
      setSelectedMember: mocks.setSelectedMember,
      updateMember: mocks.updateMember,
      members: mocks.members,
    };
    return selector === undefined ? state : selector(state);
  },
}));

vi.mock('../Forms/UnifiedMemberModal', () => ({
  UnifiedMemberModal: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div data-testid="unified-modal" /> : null,
}));

const PARENT_LINK: ChildLink[] = [
  { childId: 'anak', parentId: 'ortu', type: 'BIRTH' },
];

function member(id: string): FamilyMember {
  return { id } as unknown as FamilyMember;
}

function detailMember(id: string): FamilyMember {
  return {
    id,
    name: 'Anak Uji',
    birthDate: '1990-01-01',
    isAlive: true,
    maritalStatus: 'single',
  } as unknown as FamilyMember;
}

beforeEach(() => {
  mocks.language = 'id';
  mocks.graph = null;
  mocks.hookMember = null;
  mocks.storeMember = null;
  mocks.setSelectedMember = vi.fn();
});

afterEach(cleanup);

describe('MemberDetailSidebar wiring kinship', () => {
  it('case 1: a filled selectedMember renders the member-kinship aria-label list', () => {
    mocks.graph = buildKinshipGraph(['anak', 'ortu'], [], PARENT_LINK);
    mocks.hookMember = member('anak');
    mocks.storeMember = detailMember('anak');
    render(<MemberDetailSidebar />);
    expect(screen.getByLabelText('member-kinship')).toBeTruthy();
  });

  it('case 2: selectedMember null, the sidebar renders nothing', () => {
    mocks.graph = buildKinshipGraph(['anak', 'ortu'], [], PARENT_LINK);
    mocks.hookMember = null;
    mocks.storeMember = null;
    const { container } = render(<MemberDetailSidebar />);
    expect(container.innerHTML).toBe('');
  });

  it('case 3: father-child graph, the kinship section contains the father phrase and li elements', () => {
    mocks.graph = buildKinshipGraph(['anak', 'ortu'], [], PARENT_LINK);
    mocks.hookMember = member('anak');
    mocks.storeMember = detailMember('anak');
    render(<MemberDetailSidebar />);
    const ul = screen.getByLabelText('member-kinship');
    expect(ul.textContent).toContain('ayah');
    expect(ul.querySelectorAll('li').length).toBeGreaterThan(0);
  });

  it('case 4: graph without relations, kinship shows an empty row as an li', () => {
    mocks.graph = buildKinshipGraph(['anak'], [], []);
    mocks.hookMember = member('anak');
    mocks.storeMember = detailMember('anak');
    render(<MemberDetailSidebar />);
    const ul = screen.getByLabelText('member-kinship');
    expect(ul.querySelectorAll('li').length).toBe(1);
    expect(ul.textContent).toContain('tidak ada hubungan lain');
  });

  it('case 5: UnifiedMemberModal does not render initially', () => {
    mocks.graph = buildKinshipGraph(['anak', 'ortu'], [], PARENT_LINK);
    mocks.hookMember = member('anak');
    mocks.storeMember = detailMember('anak');
    render(<MemberDetailSidebar />);
    expect(screen.queryByTestId('unified-modal')).toBeNull();
  });

  it('case 6: clicking the Edit button still opens the modal after the wiring', () => {
    mocks.graph = buildKinshipGraph(['anak', 'ortu'], [], PARENT_LINK);
    mocks.hookMember = member('anak');
    mocks.storeMember = detailMember('anak');
    render(<MemberDetailSidebar />);
    fireEvent.click(screen.getByTitle('Edit'));
    expect(screen.getByTestId('unified-modal')).toBeTruthy();
  });
});
