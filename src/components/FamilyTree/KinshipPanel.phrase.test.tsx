/**
 * @vitest-environment jsdom
 *
 * GOAL v142-STG-KINSHIP-PHRASE phase ii: wiring the narrative phrase
 * kinshipPhrase into KinshipPanel. The pattern follows KinshipPanel.test.tsx:
 * the graph is built manually via ChildLink/partners, react-i18next is mocked
 * minimally on i18n.language.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import {
  buildKinshipGraph,
  type ChildLink,
  type KinshipGraph,
} from '../../lib/genealogy/kinship';
import { makePartnerRelation } from '../../lib/genealogy/relationship';
import { kinshipPhrase } from '../../lib/genealogy/kinship-phrase';
import type { RelationshipResult } from '../../lib/genealogy/kinship-calc';
import { KinshipPanel } from './KinshipPanel';

const { mockState } = vi.hoisted(() => ({
  mockState: { language: 'id' },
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

/** Four-generation chain: P1 parents P2, P2 parents P3, P3 parents P4. */
function fourGenGraph(): KinshipGraph {
  return buildKinshipGraph(
    ['P1', 'P2', 'P3', 'P4'],
    [],
    [link('P2', 'P1'), link('P3', 'P2'), link('P4', 'P3')],
  );
}

function parentGraph(): KinshipGraph {
  return buildKinshipGraph(['Ayah', 'Anak'], [], [link('Anak', 'Ayah')]);
}

/** Grandfather, two children (Father, Uncle), and the Father's child. */
function uncleGraph(): KinshipGraph {
  return buildKinshipGraph(
    ['Kakek', 'Ayah', 'Om', 'Anak'],
    [],
    [link('Ayah', 'Kakek'), link('Om', 'Kakek'), link('Anak', 'Ayah')],
  );
}

beforeEach(() => {
  mockState.language = 'id';
});

afterEach(cleanup);

describe('KinshipPanel kinshipPhrase phrase', () => {
  it('id phrase for parent depth 1: father or mother', () => {
    render(<KinshipPanel graph={parentGraph()} fromId="Anak" />);
    expect(screen.getByText('(ayah atau ibu)')).toBeTruthy();
  });

  it('en ancestor depth 3 phrase: great-grandparent', () => {
    mockState.language = 'en';
    render(<KinshipPanel graph={fourGenGraph()} fromId="P4" />);
    expect(screen.getByText('(great-grandparent)')).toBeTruthy();
  });

  it('id phrase for parent-sibling: uncle or aunt', () => {
    render(<KinshipPanel graph={uncleGraph()} fromId="Anak" />);
    expect(
      screen.getByText('(paman atau bibi (saudara ayah atau ibu))'),
    ).toBeTruthy();
  });

  it('id phrase for sibling-child: nephew or niece (sibling child)', () => {
    render(<KinshipPanel graph={uncleGraph()} fromId="Om" />);
    expect(screen.getByText('(keponakan (anak saudara))')).toBeTruthy();
  });

  it('unknown kind fallback does not throw and the panel still renders', () => {
    const asing = { kind: '_unknown' } as unknown as RelationshipResult;
    expect(() => kinshipPhrase(asing, 'id')).not.toThrow();
    expect(kinshipPhrase(asing, 'id')).toBe('hubungan tidak dikenal');
    render(<KinshipPanel graph={parentGraph()} fromId="Anak" />);
    expect(screen.getByText('(ayah atau ibu)')).toBeTruthy();
  });

  it('determinism: re-render produces an identical phrase', () => {
    const { rerender } = render(
      <KinshipPanel graph={uncleGraph()} fromId="Anak" />,
    );
    const first = screen.getAllByTestId('kinship-phrase').map((el) => el.textContent);
    rerender(<KinshipPanel graph={uncleGraph()} fromId="Anak" />);
    const second = screen.getAllByTestId('kinship-phrase').map((el) => el.textContent);
    expect(second).toEqual(first);
    expect(first).toContain('(paman atau bibi (saudara ayah atau ibu))');
  });

  it('the phrase span appears in the DOM for every relationship row', () => {
    render(
      <KinshipPanel
        graph={buildKinshipGraph(
          ['A', 'B', 'C'],
          [makePartnerRelation('A', 'B'), makePartnerRelation('A', 'C')],
          [],
        )}
        fromId="A"
      />,
    );
    const spans = screen.getAllByTestId('kinship-phrase');
    expect(spans).toHaveLength(2);
    for (const span of spans) {
      expect(span.textContent).toBe('(suami atau istri)');
    }
  });
});
