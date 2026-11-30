/**
 * @vitest-environment jsdom
 *
 * GOAL v140 phase ii: wiring the kinship relationship panel into the UI.
 * The test graph is built manually via ChildLink/partners, the same pattern
 * as src/lib/genealogy/kinship-calc.test.ts.
 * react-i18next is mocked minimally: the component only uses i18n.language
 * to pick the id/en locale.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import {
  buildKinshipGraph,
  type ChildLink,
  type KinshipGraph,
} from '../../lib/genealogy/kinship';
import { makePartnerRelation } from '../../lib/genealogy/relationship';
import { KinshipPanel } from './KinshipPanel';

const { mockState } = vi.hoisted(() => ({
  mockState: { language: 'id' },
}));

// react-i18next is mocked, so the locale-fixed translator the component asks
// for (`i18n.getFixedT`) resolves labels from the real locale JSON instead of
// booting i18next.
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

function link(childId: string, parentId: string): ChildLink {
  return { childId, parentId, type: 'BIRTH' };
}

/** Three-generation chain: P1 parents P2, P2 parents P3. */
function chainGraph(): KinshipGraph {
  return buildKinshipGraph(['P1', 'P2', 'P3'], [], [link('P2', 'P1'), link('P3', 'P2')]);
}

function partnerGraph(): KinshipGraph {
  return buildKinshipGraph(['A', 'B'], [makePartnerRelation('A', 'B')], []);
}

beforeEach(() => {
  mockState.language = 'id';
});

afterEach(cleanup);

describe('KinshipPanel', () => {
  it('default id label: spouse renders in Indonesian', () => {
    render(<KinshipPanel graph={partnerGraph()} fromId="A" />);
    expect(screen.getByText(/^pasangan/)).toBeTruthy();
  });

  it('en label when i18n.language changes to en', () => {
    mockState.language = 'en';
    render(<KinshipPanel graph={partnerGraph()} fromId="A" />);
    expect(screen.getByText(/^spouse/)).toBeTruthy();
  });

  it('depth renders the generation word (id) for a grandparent', () => {
    render(<KinshipPanel graph={chainGraph()} fromId="P3" />);
    expect(screen.getByText('kakek nenek (2 generasi)')).toBeTruthy();
  });

  it('depth renders the generations word (en) for a grandparent', () => {
    mockState.language = 'en';
    render(<KinshipPanel graph={chainGraph()} fromId="P3" />);
    expect(screen.getByText('grandparent (2 generations)')).toBeTruthy();
  });

  it('getPersonName is used when provided', () => {
    render(
      <KinshipPanel
        graph={partnerGraph()}
        fromId="A"
        getPersonName={(id) => `Name ${id}`}
      />,
    );
    expect(screen.getByText('Name B')).toBeTruthy();
  });

  it('personId fallback when getPersonName is not provided', () => {
    render(<KinshipPanel graph={partnerGraph()} fromId="A" />);
    expect(screen.getByText('B')).toBeTruthy();
  });

  it('id empty state when there are no other relationships', () => {
    const g = buildKinshipGraph(['X'], [], []);
    render(<KinshipPanel graph={g} fromId="X" />);
    expect(screen.getByText('tidak ada hubungan lain')).toBeTruthy();
  });

  it('en empty state when there are no other relationships', () => {
    mockState.language = 'en';
    const g = buildKinshipGraph(['X'], [], []);
    render(<KinshipPanel graph={g} fromId="X" />);
    expect(screen.getByText('no other relationships')).toBeTruthy();
  });

  it('two legal PARTNER relations render two rows', () => {
    const g = buildKinshipGraph(
      ['A', 'B', 'C'],
      [makePartnerRelation('A', 'B'), makePartnerRelation('A', 'C')],
      [],
    );
    render(<KinshipPanel graph={g} fromId="A" />);
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(screen.getAllByText(/^pasangan/)).toHaveLength(2);
  });

  it('empty graph does not crash', () => {
    const g = buildKinshipGraph([], [], []);
    render(<KinshipPanel graph={g} fromId="A" />);
    expect(screen.getByText('tidak ada hubungan lain')).toBeTruthy();
  });
});
