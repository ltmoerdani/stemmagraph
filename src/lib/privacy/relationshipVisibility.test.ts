/**
 * Unit tests for the v412 phase 1 viewer relationship filter (pure module).
 * Contract: a relationship with both ends hidden is dropped, a mix of full and
 * hidden only drops edges touching hidden, name-only passes, an empty list
 * stays empty, two calls are deterministic, fail closed for ends absent from
 * the map, and the output order follows the input.
 */
import { describe, expect, it } from 'vitest';
import { filterRelationshipsForViewer } from './relationshipVisibility';

interface Rel {
  memberId: string;
  relatedId: string;
}

describe('filterRelationshipsForViewer v412 phase 1', () => {
  it('a relationship with both ends hidden: dropped', () => {
    const out = filterRelationshipsForViewer<Rel>({
      visibilityByMemberId: { a: 'hidden', b: 'hidden' },
      relationships: [{ memberId: 'a', relatedId: 'b' }],
    });
    expect(out).toEqual([]);
  });

  it('a mix of full and hidden: only edges touching hidden are dropped', () => {
    const rels: Rel[] = [
      { memberId: 'v', relatedId: 'h1' },
      { memberId: 'h1', relatedId: 'h2' },
      { memberId: 'v', relatedId: 'd' },
      { memberId: 'd', relatedId: 's' },
    ];
    const out = filterRelationshipsForViewer<Rel>({
      visibilityByMemberId: {
        v: 'full',
        h1: 'hidden',
        h2: 'hidden',
        d: 'full',
        s: 'name-only',
      },
      relationships: rels,
    });
    expect(out.map((r) => [r.memberId, r.relatedId])).toEqual([
      ['v', 'd'],
      ['d', 's'],
    ]);
  });

  it('a name-only end still passes: only hidden is protected', () => {
    const out = filterRelationshipsForViewer<Rel>({
      visibilityByMemberId: { n1: 'name-only', n2: 'name-only', f: 'full' },
      relationships: [
        { memberId: 'n1', relatedId: 'n2' },
        { memberId: 'f', relatedId: 'n1' },
      ],
    });
    expect(out).toHaveLength(2);
  });

  it('an empty relationship list: empty result', () => {
    const out = filterRelationshipsForViewer<Rel>({
      visibilityByMemberId: { a: 'full' },
      relationships: [],
    });
    expect(out).toEqual([]);
  });

  it('an end absent from the map: dropped, fail closed', () => {
    const out = filterRelationshipsForViewer<Rel>({
      visibilityByMemberId: { a: 'full' },
      relationships: [
        { memberId: 'a', relatedId: 'untracked' },
        { memberId: 'also-untracked', relatedId: 'a' },
      ],
    });
    expect(out).toEqual([]);
  });

  it('determinism: two calls with the same input give identical results', () => {
    const rels: Rel[] = [
      { memberId: 'a', relatedId: 'b' },
      { memberId: 'b', relatedId: 'c' },
      { memberId: 'c', relatedId: 'h' },
    ];
    const map = { a: 'full', b: 'name-only', c: 'full', h: 'hidden' } as const;
    const first = filterRelationshipsForViewer<Rel>({
      visibilityByMemberId: map,
      relationships: rels,
    });
    const second = filterRelationshipsForViewer<Rel>({
      visibilityByMemberId: map,
      relationships: rels,
    });
    expect(first).toEqual(second);
    expect(first.map((r) => [r.memberId, r.relatedId])).toEqual([
      ['a', 'b'],
      ['b', 'c'],
    ]);
  });

  it('the output order follows the input order with no re-sorting', () => {
    const rels: Rel[] = [
      { memberId: 'z', relatedId: 'y' },
      { memberId: 'a', relatedId: 'c' },
    ];
    const out = filterRelationshipsForViewer<Rel>({
      visibilityByMemberId: { z: 'full', y: 'full', a: 'full', c: 'full' },
      relationships: rels,
    });
    expect(out.map((r) => r.memberId)).toEqual(['z', 'a']);
  });
});
