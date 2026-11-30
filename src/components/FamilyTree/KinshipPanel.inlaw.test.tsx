/**
 * @vitest-environment jsdom
 *
 * GOAL v180-ii STG INLAW PANEL DISPLAY: render in-law labels and alias
 * notes in KinshipPanel with three-layer priority (alias first, then
 * in-law, then the plain phrase) exactly like MemberDetailSidebarKinship. The graph,
 * render, and data-testid assertion mock pattern is copy-adapted from
 * KinshipPanel.phrase.test.tsx. The phrase stub and alias stub use a partial
 * importOriginal mock following the alias-ui.test.tsx pattern because the pure graph never
 * produces in-law phrases or regional aliases.
 *
 * v257 test-only sync: the besan mertua ipar menantu keys now live in
 * KINSHIP_ALIASES (v253-vi onward) so the alias path wins over the
 * in-law path on those phrases; the related cases use the
 * dual-source alias-note expectation.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import {
  buildKinshipGraph,
  makePartnerRelation,
  type ChildLink,
  type KinshipGraph,
} from '../../lib/genealogy/kinship';
import type { RelationshipResult } from '../../lib/genealogy/kinship-calc';
import type { AliasDisplay } from '../../lib/genealogy/kinship-alias-note';
import { KinshipPanel } from './KinshipPanel';

const mocks = vi.hoisted(() => ({
  language: 'id' as 'id' | 'en',
  phraseStub: null as
    | null
    | ((result: RelationshipResult, locale: 'id' | 'en') => string),
  aliasStub: null as
    | null
    | ((phrase: string, locale: 'id' | 'en') => AliasDisplay | null),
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

function link(childId: string, parentId: string): ChildLink {
  return { childId, parentId, type: 'BIRTH' };
}

/** One partner relation: from the child's perspective, their spouse. */
function partnerGraph(): KinshipGraph {
  return buildKinshipGraph(
    ['anak', 'pasangan'],
    [makePartnerRelation('anak', 'pasangan')],
    [],
  );
}

/** One parent-child relation: from the Father's perspective, his child. */
function childGraph(): KinshipGraph {
  return buildKinshipGraph(['Ayah', 'Anak'], [], [link('Anak', 'Ayah')]);
}

beforeEach(() => {
  mocks.language = 'id';
  mocks.phraseStub = null;
  mocks.aliasStub = null;
});

afterEach(cleanup);

describe('KinshipPanel in-law and alias note (v180-ii)', () => {
  it('besan phrase is now a key map, the alias path wins with a dual-source note span', () => {
    mocks.phraseStub = () => 'besan';
    render(<KinshipPanel graph={partnerGraph()} fromId="anak" />);
    const ul = screen.getByLabelText('kinship');
    expect(ul.textContent).toContain('harta mas kawin');
    const spans = screen.getAllByTestId('kinship-alias-note');
    expect(spans).toHaveLength(1);
    expect(spans[0].textContent).toContain('dua orang tua karena anak kawin');
    expect(spans[0].textContent).toContain('oldid 1312530');
    expect(screen.queryAllByTestId('kinship-inlaw-note')).toHaveLength(0);
  });

  it('mertua phrase is now a key map, the alias path wins with a dual-source note span', () => {
    mocks.phraseStub = () => 'mertua';
    render(<KinshipPanel graph={partnerGraph()} fromId="anak" />);
    const ul = screen.getByLabelText('kinship');
    expect(ul.textContent).toContain('harta mas kawin');
    const spans = screen.getAllByTestId('kinship-alias-note');
    expect(spans).toHaveLength(1);
    expect(spans[0].textContent).toContain(
      'KBBI VI: orang tua istri atau suami',
    );
    expect(spans[0].textContent).toContain('oldid 1463005');
    expect(screen.queryAllByTestId('kinship-inlaw-note')).toHaveLength(0);
  });

  it('ipar phrase is now a key map, the alias path wins with a dual-source note span', () => {
    mocks.phraseStub = () => 'ipar';
    render(<KinshipPanel graph={partnerGraph()} fromId="anak" />);
    const ul = screen.getByLabelText('kinship');
    expect(ul.textContent).toContain('harta mas kawin');
    const spans = screen.getAllByTestId('kinship-alias-note');
    expect(spans).toHaveLength(1);
    expect(spans[0].textContent).toContain('i.par dua makna');
    expect(spans[0].textContent).toContain('oldid 1463006');
    expect(screen.queryAllByTestId('kinship-inlaw-note')).toHaveLength(0);
  });

  it('regional aki alias phrase renders the alias note span without an in-law span', () => {
    mocks.phraseStub = () => 'aki';
    render(<KinshipPanel graph={partnerGraph()} fromId="anak" />);
    const ul = screen.getByLabelText('kinship');
    expect(ul.textContent).toContain('kakek nenek');
    const spans = screen.getAllByTestId('kinship-alias-note');
    expect(spans).toHaveLength(1);
    // The alias note template ships in English since the alias module moved to
    // English copy; the standard label stays locale-dependent.
    expect(spans[0].textContent).toBe('regional term for kakek nenek');
    expect(screen.queryAllByTestId('kinship-inlaw-note')).toHaveLength(0);
  });

  it('plain standard child phrase without alias or in-law spans', () => {
    render(<KinshipPanel graph={childGraph()} fromId="Ayah" />);
    expect(screen.getByText('(anak laki-laki atau anak perempuan)')).toBeTruthy();
    expect(screen.queryAllByTestId('kinship-alias-note')).toHaveLength(0);
    expect(screen.queryAllByTestId('kinship-inlaw-note')).toHaveLength(0);
  });

  it('locale en: mertua is now a key map, bridewealth property label plus dual-source note', () => {
    mocks.language = 'en';
    mocks.phraseStub = () => 'mertua';
    render(<KinshipPanel graph={partnerGraph()} fromId="anak" />);
    const ul = screen.getByLabelText('kinship');
    expect(ul.textContent).toContain('bridewealth property');
    const spans = screen.getAllByTestId('kinship-alias-note');
    expect(spans).toHaveLength(1);
    expect(spans[0].textContent).toContain(
      'KBBI VI: orang tua istri atau suami',
    );
    expect(spans[0].textContent).toContain('oldid 1463005');
    expect(screen.queryAllByTestId('kinship-inlaw-note')).toHaveLength(0);
  });

  it('an unrecognized phrase is still rendered plain via the kinship-phrase span', () => {
    mocks.phraseStub = () => 'frasa asing';
    render(<KinshipPanel graph={partnerGraph()} fromId="anak" />);
    expect(screen.getByText('(frasa asing)')).toBeTruthy();
    expect(screen.queryAllByTestId('kinship-alias-note')).toHaveLength(0);
    expect(screen.queryAllByTestId('kinship-inlaw-note')).toHaveLength(0);
  });

  it('note takes priority over region when both exist (v176-ii decision)', () => {
    mocks.phraseStub = () => 'kakek atau nenek';
    mocks.aliasStub = () => ({
      label: 'kakek nenek',
      note: 'catatan utama',
      region: 'Jawa',
      register: 'hormat',
    });
    render(<KinshipPanel graph={partnerGraph()} fromId="anak" />);
    const spans = screen.getAllByTestId('kinship-alias-note');
    expect(spans).toHaveLength(1);
    expect(spans[0].textContent).toBe('catatan utama');
    expect(spans[0].textContent).not.toContain('Jawa');
  });
});
