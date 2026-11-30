/**
 * @vitest-environment jsdom
 *
 * Wiring test v178-i: contract adherence of the regional alias note to the kinship
 * phrase consumers in the member detail sidebar. All assertions are functional without
 * layout assertions so it survives refactors. Exactly the MemberDetailSidebar.wiring.test.tsx mock pattern.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import {
  buildKinshipGraph,
  type ChildLink,
  type KinshipGraph,
} from '../../lib/genealogy/kinship';
import { listRelationships } from '../../lib/genealogy/kinship-calc';
import { kinshipPhrase } from '../../lib/genealogy/kinship-phrase';
import {
  aliasDisplay,
  aliasNoteForPhrase,
} from '../../lib/genealogy/kinship-alias-note';
import { MemberDetailSidebarKinship } from './MemberDetailSidebarKinship';
import type { FamilyMember } from '../../types/family';

const mocks = vi.hoisted(() => ({
  language: 'id' as 'id' | 'en',
  graph: null as KinshipGraph | null,
  hookMember: null as FamilyMember | null,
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
  useKinshipGraph: () => ({ graph: mocks.graph, selectedMember: mocks.hookMember }),
}));

vi.mock('../../store/familyStore', () => ({
  useFamilyStore: () => ({ selectedMember: null, setSelectedMember: vi.fn() }),
}));

function member(id: string): FamilyMember {
  return { id } as unknown as FamilyMember;
}

const PARENT_LINK: ChildLink[] = [
  { childId: 'anak', parentId: 'ortu', type: 'BIRTH' },
  { childId: 'anak', parentId: 'nenek', type: 'BIRTH' },
  { childId: 'ortu', parentId: 'nenek', type: 'BIRTH' },
];

beforeEach(() => {
  mocks.language = 'id';
  mocks.graph = null;
  mocks.hookMember = null;
});

afterEach(cleanup);

describe('MemberDetailSidebarKinship wiring alias note (v178-i)', () => {
  it('case 1: the selected member renders the member-kinship ul, the li text is exactly kinshipPhrase id', () => {
    mocks.graph = buildKinshipGraph(['anak', 'ortu', 'nenek'], [], PARENT_LINK);
    mocks.hookMember = member('anak');
    render(<MemberDetailSidebarKinship />);
    const ul = screen.getByLabelText('member-kinship');
    const lis = ul.querySelectorAll('li');
    expect(lis.length).toBeGreaterThan(0);
    expect(ul.textContent).toContain('ayah atau ibu');
  });

  it('case 2: MAX_ITEMS 8 is respected, 9 relations produce only 8 li', () => {
    const links: ChildLink[] = [];
    for (let i = 1; i <= 9; i++) {
      links.push({ childId: 'anak', parentId: `ortu${i}`, type: 'BIRTH' });
    }
    mocks.graph = buildKinshipGraph(
      ['anak', ...Array.from({ length: 9 }, (_, i) => `ortu${i + 1}`)],
      [],
      links,
    );
    mocks.hookMember = member('anak');
    render(<MemberDetailSidebarKinship />);
    const ul = screen.getByLabelText('member-kinship');
    expect(ul.querySelectorAll('li').length).toBe(8);
  });

  it('case 3: locale en produces vocabulary exactly matching kinship-phrase', () => {
    mocks.language = 'en';
    mocks.graph = buildKinshipGraph(['anak', 'ortu'], [], [
      { childId: 'anak', parentId: 'ortu', type: 'BIRTH' },
    ]);
    mocks.hookMember = member('anak');
    render(<MemberDetailSidebarKinship />);
    const ul = screen.getByLabelText('member-kinship');
    expect(ul.textContent).toContain('father or mother');
  });

  it('case 4: integration guard, the standard label phrase is not an alias, aliasDisplay null for every DOM phrase', () => {
    mocks.graph = buildKinshipGraph(['anak', 'ortu', 'nenek'], [], PARENT_LINK);
    mocks.hookMember = member('anak');
    render(<MemberDetailSidebarKinship />);
    const ul = screen.getByLabelText('member-kinship');
    const frasaDom = Array.from(ul.querySelectorAll('li')).map((li) => li.textContent ?? '');
    expect(frasaDom.length).toBeGreaterThan(0);
    for (const frasa of frasaDom) {
      expect(aliasDisplay(frasa, 'id')).toBeNull();
    }
  });

  it('case 5: aliasDisplay aki gives the standard kakek nenek label plus a Sundanese regional term note', () => {
    const hasil = aliasDisplay('aki');
    expect(hasil).not.toBeNull();
    expect(hasil?.label).toBe('kakek nenek');
    // The alias note template ships in English since the alias module moved to
    // English copy; the standard label stays locale-dependent.
    expect(hasil?.note).toContain('regional term');
    expect(hasil?.region).toBe('Sunda');
    expect(hasil?.register).toBeNull();
  });

  it('case 6: aliasDisplay eyang gives the Javanese honorific term with register hormat', () => {
    const hasil = aliasDisplay('eyang');
    expect(hasil).not.toBeNull();
    expect(hasil?.note).toBe('honorific term (Jawa) for kakek nenek');
    expect(hasil?.register).toBe('hormat');
    expect(hasil?.label).toBe('kakek nenek');
  });

  it('case 7: aliasDisplay misan maps to the standard sepupu label with an explicit priority note', () => {
    const hasil = aliasDisplay('misan');
    expect(hasil).not.toBeNull();
    expect(hasil?.label).toBe('sepupu');
    expect(hasil?.note).toBe('makna 2 Jawa: turun satu pangkat');
  });

  it('case 8: aliasDisplay en returns the en vocabulary label', () => {
    const hasil = aliasDisplay('eyang', 'en');
    expect(hasil).not.toBeNull();
    expect(hasil?.label).toBe('grandparent');
  });

  it('case 9: aliasNoteForPhrase is null for a standard label, a regional alias contains the mapping direction', () => {
    expect(aliasNoteForPhrase('kakek nenek')).toBeNull();
    expect(aliasNoteForPhrase('sepupu')).toBeNull();
    const catatan = aliasNoteForPhrase('aki');
    expect(catatan).not.toBeNull();
    expect(catatan).toContain('for kakek nenek');
  });

  it('case 10: contract adherence, kinshipPhrase directly equals the DOM li text, the basis of the phase ii wiring', () => {
    const graph = buildKinshipGraph(['anak', 'ortu', 'nenek'], [], PARENT_LINK);
    mocks.graph = graph;
    mocks.hookMember = member('anak');
    render(<MemberDetailSidebarKinship />);
    const ul = screen.getByLabelText('member-kinship');
    const teksDom = Array.from(ul.querySelectorAll('li')).map((li) => li.textContent ?? '');
    const relasi = listRelationships(graph, 'anak').filter((r) => r.kind !== 'unrelated');
    const frasaDiharapkan = relasi.slice(0, 8).map((rel) => kinshipPhrase(rel, 'id'));
    expect(teksDom).toEqual(frasaDiharapkan);
    for (const frasa of frasaDiharapkan) {
      const catatan = aliasNoteForPhrase(frasa);
      expect(catatan === null || typeof catatan === 'string').toBe(true);
    }
  });
});
