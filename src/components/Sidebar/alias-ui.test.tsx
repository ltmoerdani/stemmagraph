/**
 * @vitest-environment jsdom
 *
 * Alias UI test v179-i: render behavior of MemberDetailSidebarKinship when a
 * kinship phrase is recognized as an aliasDisplay. Region-only, register-only,
 * and note priority cases are set up through an aliasDisplay stub (partial mock with
 * importOriginal) because the real alias table always fills the note for regional
 * entries. The mock and render pattern are exactly MemberDetailSidebarKinship.wiring.test.tsx.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { AliasDisplay } from '../../lib/genealogy/kinship-alias-note';
import type { RelationshipResult } from '../../lib/genealogy/kinship-calc';
import {
  buildKinshipGraph,
  makePartnerRelation,
  type ChildLink,
  type KinshipGraph,
} from '../../lib/genealogy/kinship';
import { MemberDetailSidebarKinship } from './MemberDetailSidebarKinship';
import type { FamilyMember } from '../../types/family';

const mocks = vi.hoisted(() => ({
  language: 'id' as 'id' | 'en',
  graph: null as KinshipGraph | null,
  hookMember: null as FamilyMember | null,
  aliasStub: null as
    | null
    | ((phrase: string, locale: 'id' | 'en') => AliasDisplay | null),
  phraseStub: null as
    | null
    | ((result: RelationshipResult, locale: 'id' | 'en') => string),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ i18n: { language: mocks.language } }),
}));

vi.mock('../../hooks/useKinshipGraph', () => ({
  useKinshipGraph: () => ({ graph: mocks.graph, selectedMember: mocks.hookMember }),
}));

vi.mock('../../store/familyStore', () => ({
  useFamilyStore: () => ({ selectedMember: null, setSelectedMember: vi.fn() }),
}));

vi.mock('../../lib/genealogy/kinship-alias-note', async (importOriginal) => {
  const asli = await importOriginal<
    typeof import('../../lib/genealogy/kinship-alias-note')
  >();
  return {
    ...asli,
    aliasDisplay: (phrase: string, locale: 'id' | 'en' = 'id'): AliasDisplay | null =>
      mocks.aliasStub !== null
        ? mocks.aliasStub(phrase, locale)
        : asli.aliasDisplay(phrase, locale),
  };
});

vi.mock('../../lib/genealogy/kinship-phrase', async (importOriginal) => {
  const asli = await importOriginal<
    typeof import('../../lib/genealogy/kinship-phrase')
  >();
  return {
    ...asli,
    kinshipPhrase: (result: RelationshipResult, lang: 'id' | 'en'): string =>
      mocks.phraseStub !== null
        ? mocks.phraseStub(result, lang)
        : asli.kinshipPhrase(result, lang),
  };
});

function member(id: string): FamilyMember {
  return { id } as unknown as FamilyMember;
}

const PARENT_LINK: ChildLink[] = [
  { childId: 'anak', parentId: 'ortu', type: 'BIRTH' },
];

beforeEach(() => {
  mocks.language = 'id';
  mocks.graph = null;
  mocks.hookMember = null;
  mocks.aliasStub = null;
  mocks.phraseStub = null;
});

afterEach(cleanup);

function renderSidebar(id: string): void {
  mocks.hookMember = member(id);
  render(<MemberDetailSidebarKinship />);
}

describe('MemberDetailSidebarKinship alias ui (v179-i)', () => {
  it('case 1: the phrase is recognized as an alias with a note, the standard label renders plus a note span containing the note', () => {
    mocks.graph = buildKinshipGraph(
      ['anak', 'ortu', 'nenek', 'buyut'],
      [],
      [
        { childId: 'anak', parentId: 'ortu', type: 'BIRTH' },
        { childId: 'ortu', parentId: 'nenek', type: 'BIRTH' },
        { childId: 'nenek', parentId: 'buyut', type: 'BIRTH' },
      ],
    );
    renderSidebar('anak');
    const ul = screen.getByLabelText('member-kinship');
    expect(ul.textContent).toContain('keturunan');
    const spans = screen.getAllByTestId('member-kinship-alias-note');
    expect(spans.length).toBe(1);
    expect(spans[0].textContent).toContain('dua arah');
  });

  it('case 2: an alias without a note but with a region, the span contains the region', () => {
    mocks.graph = buildKinshipGraph(['anak', 'ortu'], [], PARENT_LINK);
    mocks.aliasStub = () => ({
      label: 'orang tua',
      note: null,
      region: 'Sunda',
      register: null,
    });
    renderSidebar('anak');
    const ul = screen.getByLabelText('member-kinship');
    expect(ul.textContent).toContain('orang tua');
    const spans = screen.getAllByTestId('member-kinship-alias-note');
    expect(spans.length).toBe(1);
    expect(spans[0].textContent).toBe('Sunda');
  });

  it('case 3: an alias with only a register, the span contains the register', () => {
    mocks.graph = buildKinshipGraph(['anak', 'saudara', 'ortu'], [], [
      { childId: 'anak', parentId: 'ortu', type: 'BIRTH' },
      { childId: 'saudara', parentId: 'ortu', type: 'BIRTH' },
    ]);
    mocks.aliasStub = (phrase) =>
      phrase === 'kakak atau adik'
        ? { label: 'saudara', note: null, region: null, register: 'hormat' }
        : null;
    renderSidebar('anak');
    const spans = screen.getAllByTestId('member-kinship-alias-note');
    expect(spans.length).toBe(1);
    expect(spans[0].textContent).toBe('hormat');
  });

  it('case 4: note takes priority over region when both exist', () => {
    mocks.graph = buildKinshipGraph(['anak', 'ortu', 'nenek'], [], [
      { childId: 'anak', parentId: 'ortu', type: 'BIRTH' },
      { childId: 'ortu', parentId: 'nenek', type: 'BIRTH' },
    ]);
    mocks.aliasStub = (phrase) =>
      phrase === 'kakek atau nenek'
        ? { label: 'kakek nenek', note: 'catatan utama', region: 'Jawa', register: 'hormat' }
        : null;
    renderSidebar('anak');
    const spans = screen.getAllByTestId('member-kinship-alias-note');
    expect(spans.length).toBe(1);
    expect(spans[0].textContent).toBe('catatan utama');
    expect(spans[0].textContent).not.toContain('Jawa');
  });

  it('case 5: an unrecognized phrase, aliasDisplay null, no extra span, plain text', () => {
    mocks.graph = buildKinshipGraph(['anak', 'ortu'], [], PARENT_LINK);
    renderSidebar('anak');
    const ul = screen.getByLabelText('member-kinship');
    const lis = ul.querySelectorAll('li');
    expect(lis.length).toBe(1);
    expect(lis[0].textContent).toBe('ayah atau ibu');
    expect(ul.querySelector('span[data-testid="member-kinship-alias-note"]')).toBeNull();
  });

  it('case 6: the phrase is recognized without any of the three metadata, label only with no span', () => {
    mocks.graph = buildKinshipGraph(['orang', 'anak', 'cucu'], [], [
      { childId: 'anak', parentId: 'orang', type: 'BIRTH' },
      { childId: 'cucu', parentId: 'anak', type: 'BIRTH' },
    ]);
    mocks.aliasStub = (phrase) =>
      phrase === 'anak laki-laki atau anak perempuan'
        ? { label: 'anak', note: null, region: null, register: null }
        : null;
    renderSidebar('orang');
    const ul = screen.getByLabelText('member-kinship');
    const lis = Array.from(ul.querySelectorAll('li'));
    const liLabel = lis.find((li) => li.textContent === 'anak');
    expect(liLabel).toBeDefined();
    expect(liLabel?.querySelector('span')).toBeNull();
    expect(screen.queryAllByTestId('member-kinship-alias-note')).toHaveLength(0);
  });

  it('case 7: id and en locale support on the label', () => {
    mocks.graph = buildKinshipGraph(['anak', 'ortu'], [], PARENT_LINK);
    mocks.aliasStub = (phrase, locale) =>
      phrase === 'ayah atau ibu' || phrase === 'father or mother'
        ? {
            label: locale === 'en' ? 'parent' : 'orang tua',
            note: null,
            region: null,
            register: null,
          }
        : null;
    renderSidebar('anak');
    const ulId = screen.getByLabelText('member-kinship');
    expect(ulId.textContent).toContain('orang tua');
    expect(ulId.textContent).not.toContain('parent');
    cleanup();
    mocks.language = 'en';
    renderSidebar('anak');
    const ulEn = screen.getByLabelText('member-kinship');
    expect(ulEn.textContent).toContain('parent');
    expect(ulEn.textContent).not.toContain('orang tua');
  });

  it('case 8: relations of kind unrelated are hidden from the list', () => {
    mocks.graph = buildKinshipGraph(['anak', 'ortu', 'jauh'], [], PARENT_LINK);
    renderSidebar('anak');
    const ul = screen.getByLabelText('member-kinship');
    const lis = ul.querySelectorAll('li');
    expect(lis.length).toBe(1);
    expect(ul.textContent).not.toContain('tidak ada hubungan kekerabatan');
    expect(ul.textContent).not.toContain('jauh');
  });

  it('case 9: mertua is now a key map, the alias path wins with a dual-source note span', () => {
    mocks.graph = buildKinshipGraph(
      ['anak', 'pasangan'],
      [makePartnerRelation('anak', 'pasangan')],
      [],
    );
    mocks.phraseStub = () => 'mertua';
    renderSidebar('anak');
    const ul = screen.getByLabelText('member-kinship');
    expect(ul.textContent).toContain('harta mas kawin');
    const spans = screen.getAllByTestId('member-kinship-alias-note');
    expect(spans.length).toBe(1);
    expect(spans[0].textContent).toContain(
      'KBBI VI: orang tua istri atau suami',
    );
    expect(spans[0].textContent).toContain('DUA SUMBER');
    expect(spans[0].textContent).toContain('oldid 1463005');
    expect(
      screen.queryAllByTestId('member-kinship-inlaw-note'),
    ).toHaveLength(0);
  });

  it('case 10: besan is now a key map, dual-source alias note span, no in-law path', () => {
    mocks.graph = buildKinshipGraph(
      ['anak', 'pasangan'],
      [makePartnerRelation('anak', 'pasangan')],
      [],
    );
    mocks.phraseStub = () => 'Besan';
    renderSidebar('anak');
    const spans = screen.getAllByTestId('member-kinship-alias-note');
    expect(spans[0].textContent).toContain('dua orang tua karena anak kawin');
    expect(spans[0].textContent).toContain('oldid 1312530');
    expect(
      screen.queryAllByTestId('member-kinship-inlaw-note'),
    ).toHaveLength(0);
  });

  it('case 11: locale en in-law label from inlawLabel en, alias priority still primary', () => {
    mocks.graph = buildKinshipGraph(
      ['anak', 'pasangan'],
      [makePartnerRelation('anak', 'pasangan')],
      [],
    );
    mocks.language = 'en';
    mocks.phraseStub = () => 'menantu';
    renderSidebar('anak');
    let ul = screen.getByLabelText('member-kinship');
    expect(ul.textContent).toContain('bridewealth property');
    expect(ul.textContent).toContain('istri atau suami dari anak kita');
    expect(ul.textContent).toContain('oldid 1350531');
    cleanup();
    // Alias priority: a phrase recognized as an alias never enters the in-law path.
    mocks.phraseStub = null;
    mocks.aliasStub = (phrase) =>
      phrase === 'suami atau istri' || phrase === 'husband or wife'
        ? { label: 'pasangan', note: null, region: null, register: 'hormat' }
        : null;
    renderSidebar('anak');
    ul = screen.getByLabelText('member-kinship');
    expect(screen.getAllByTestId('member-kinship-alias-note')).toHaveLength(1);
    expect(screen.queryAllByTestId('member-kinship-inlaw-note')).toHaveLength(0);
  });
});
