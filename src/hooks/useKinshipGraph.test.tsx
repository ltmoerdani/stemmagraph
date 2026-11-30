/**
 * @vitest-environment jsdom
 *
 * GOAL v143-i: the useKinshipGraph hook as a store-to-KinshipGraph bridge.
 * useFamilyStore is mocked via vi.mock with fixture state (the
 * KinshipPanelMount.test.tsx v141 pattern). The hook is tested as pure data:
 * spouse/parent mapping, duplication, memoization, and forwarding of
 * selectedMember.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, cleanup } from '@testing-library/react';
import type { FamilyMember } from '../types/family';
import type { MemberRelationship } from '../lib/adapters';
import { useKinshipGraph } from './useKinshipGraph';

interface FixtureState {
  members: FamilyMember[];
  relationships: MemberRelationship[];
  selectedMember: FamilyMember | null;
}

const { mockState } = vi.hoisted(() => ({
  mockState: {
    state: {
      members: [],
      relationships: [],
      selectedMember: null,
    } as unknown as Record<string, unknown>,
  },
}));

vi.mock('../store/familyStore', () => ({
  useFamilyStore: (sel: (s: FixtureState) => unknown) =>
    sel(mockState.state as unknown as FixtureState),
}));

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

function renderKinship() {
  return renderHook(() => useKinshipGraph());
}

afterEach(cleanup);

describe('useKinshipGraph', () => {
  it('graph is empty when members are empty', () => {
    setState([], [], null);
    const { result } = renderKinship();
    expect(result.current.graph.partners.size).toBe(0);
    expect(result.current.graph.parentsOf('A')).toEqual([]);
    expect(result.current.graph.childrenOf('A')).toEqual([]);
    expect(result.current.graph.siblingsOf('A')).toEqual([]);
  });

  it('spouse maps to a bidirectional partner link', () => {
    const A = member('A', 'Andi');
    const B = member('B', 'Budi');
    setState([A, B], [rel('r1', 'A', 'B', 'spouse')], null);
    const { result } = renderKinship();
    expect(result.current.graph.partners.get('A')).toEqual(['B']);
    expect(result.current.graph.partners.get('B')).toEqual(['A']);
  });

  it('parent maps to ChildLink with the correct direction', () => {
    const A = member('A', 'Andi');
    const C = member('C', 'Citra');
    // Store convention: memberId is the parent, relatedId is the child.
    setState([A, C], [rel('r1', 'A', 'C', 'parent')], null);
    const { result } = renderKinship();
    expect(result.current.graph.parentsOf('C')).toEqual(['A']);
    expect(result.current.graph.childrenOf('A')).toEqual(['C']);
    expect(result.current.graph.parentsOf('A')).toEqual([]);
  });

  it('duplicate links are not added twice', () => {
    const A = member('A', 'Andi');
    const B = member('B', 'Budi');
    const C = member('C', 'Citra');
    setState(
      [A, B, C],
      [
        rel('r1', 'A', 'B', 'spouse'),
        rel('r2', 'A', 'B', 'spouse'),
        rel('r3', 'B', 'C', 'parent'),
        rel('r4', 'B', 'C', 'parent'),
      ],
      null,
    );
    const { result } = renderKinship();
    expect(result.current.graph.partners.get('A')).toEqual(['B']);
    expect(result.current.graph.parentsOf('C')).toEqual(['B']);
    expect(result.current.graph.childrenOf('B')).toEqual(['C']);
  });

  it('memo is stable across renders when the input is the same', () => {
    const A = member('A', 'Andi');
    const B = member('B', 'Budi');
    setState([A, B], [rel('r1', 'A', 'B', 'spouse')], A);
    const { result, rerender } = renderKinship();
    const first = result.current;
    rerender();
    expect(result.current.graph).toBe(first.graph);
    expect(result.current.selectedMember).toBe(first.selectedMember);
  });

  it('graph changes when relationships change', () => {
    const A = member('A', 'Andi');
    const B = member('B', 'Budi');
    setState([A, B], [], null);
    const { result, rerender } = renderKinship();
    expect(result.current.graph.partners.get('A')).toBeUndefined();
    setState([A, B], [rel('r1', 'A', 'B', 'spouse')], null);
    rerender();
    expect(result.current.graph.partners.get('A')).toEqual(['B']);
  });

  it('selectedMember is forwarded', () => {
    const A = member('A', 'Andi');
    setState([A], [], A);
    const { result } = renderKinship();
    expect(result.current.selectedMember).toBe(A);
    expect(result.current.selectedMember?.id).toBe('A');
  });

  it('null selectedMember is forwarded', () => {
    const A = member('A', 'Andi');
    setState([A], [], null);
    const { result } = renderKinship();
    expect(result.current.selectedMember).toBeNull();
  });

  it('insertion order is stable and deterministic', () => {
    const A = member('A', 'Andi');
    const B = member('B', 'Budi');
    const C = member('C', 'Citra');
    const rels = [
      rel('r1', 'A', 'C', 'parent'),
      rel('r2', 'B', 'C', 'parent'),
    ];
    setState([A, B, C], rels, null);
    const { result } = renderKinship();
    expect(result.current.graph.parentsOf('C')).toEqual(['A', 'B']);
    // The same input called again yields an identical order.
    setState([A, B, C], [...rels], null);
    const first = result.current.graph;
    const { result: second } = renderKinship();
    expect(second.current.graph.parentsOf('C')).toEqual(
      first.parentsOf('C'),
    );
  });

  it('an id that is not in members stays safe', () => {
    const A = member('A', 'Andi');
    // The rel points at id 'X' which is not registered as a member.
    setState(
      [A],
      [
        rel('r1', 'A', 'X', 'parent'),
        rel('r2', 'X', 'A', 'spouse'),
      ],
      null,
    );
    const { result } = renderKinship();
    expect(() => result.current.graph.parentsOf('X')).not.toThrow();
    expect(result.current.graph.parentsOf('X')).toEqual([]);
    expect(result.current.graph.childrenOf('A')).toEqual([]);
    expect(result.current.graph.partners.get('A')).toEqual(['X']);
  });
});
