/**
 * Unit tests for the pure mergeMembers module (v390 phase 1).
 * Coverage: cycle guard, two-way rewire, double-row dedup, internal
 * primary<->duplicate edge, passthrough fact reassign.
 */
import { describe, it, expect } from 'vitest';
import {
  isParentChildConnected,
  planRelationshipRewire,
  planEventReassign,
} from './mergeMembers';

describe('isParentChildConnected (guard cycle parent-child)', () => {
  const rels = [
    { id: 'r1', memberId: 'A', relatedId: 'B', type: 'parent' }, // A is the parent of B
    { id: 'r2', memberId: 'C', relatedId: 'B', type: 'child' }, // C is a child of B
    { id: 'r3', memberId: 'X', relatedId: 'Y', type: 'spouse' }, // not relevant
  ];

  it('a direct ancestor is detected', () => {
    expect(isParentChildConnected('B', 'A', rels)).toBe(true);
  });

  it('a direct descendant is detected', () => {
    expect(isParentChildConnected('A', 'B', rels)).toBe(true);
  });

  it('a multi-hop ancestor is detected (grandchild)', () => {
    const chain = [
      { id: 'c1', memberId: 'G1', relatedId: 'G2', type: 'parent' },
      { id: 'c2', memberId: 'G2', relatedId: 'G3', type: 'parent' },
    ];
    expect(isParentChildConnected('G1', 'G3', chain)).toBe(true);
  });

  it('spouse alone is not considered a parent-child connection', () => {
    expect(isParentChildConnected('X', 'Y', rels)).toBe(false);
  });

  it('no relationships at all means no connection', () => {
    expect(isParentChildConnected('P', 'Q', [])).toBe(false);
  });
});

describe('planRelationshipRewire (v390)', () => {
  it('rewires a relationship from the duplicate memberId side', () => {
    const rels = [
      { id: 'r1', memberId: 'D', relatedId: 'W', type: 'spouse' },
    ];
    const plan = planRelationshipRewire('D', 'P', rels);
    expect(plan.rewire).toEqual(['r1']);
    expect(plan.delete).toEqual([]);
  });

  it('rewires a relationship from the duplicate relatedId side', () => {
    const rels = [
      { id: 'r2', memberId: 'W', relatedId: 'D', type: 'parent' },
    ];
    const plan = planRelationshipRewire('D', 'P', rels);
    expect(plan.rewire).toEqual(['r2']);
    expect(plan.delete).toEqual([]);
  });

  it('the internal primary<->duplicate edge is deleted', () => {
    const rels = [
      { id: 'r3', memberId: 'P', relatedId: 'D', type: 'spouse' },
      { id: 'r4', memberId: 'D', relatedId: 'P', type: 'child' },
    ];
    const plan = planRelationshipRewire('D', 'P', rels);
    expect(plan.rewire).toEqual([]);
    expect(plan.delete).toEqual(['r3', 'r4']);
  });

  it('a duplicate row after rewire is deleted (dedup)', () => {
    // D->W spouse and P->W spouse: after the rewire, D->W becomes P->W which is
    // identical to the existing P->W row, so the rewired row is deleted.
    const rels = [
      { id: 'r5', memberId: 'D', relatedId: 'W', type: 'spouse' },
      { id: 'r6', memberId: 'P', relatedId: 'W', type: 'spouse' },
    ];
    const plan = planRelationshipRewire('D', 'P', rels);
    expect(plan.rewire).toEqual([]);
    expect(plan.delete).toEqual(['r5']);
  });

  it('symmetric dedup: the duplicate on the relatedId side yields the same key', () => {
    const rels = [
      { id: 'r7', memberId: 'W', relatedId: 'D', type: 'spouse' },
      { id: 'r8', memberId: 'W', relatedId: 'P', type: 'spouse' },
    ];
    const plan = planRelationshipRewire('D', 'P', rels);
    expect(plan.rewire).toEqual([]);
    expect(plan.delete).toEqual(['r7']);
  });

  it('no relationship touching the duplicate gives an empty plan', () => {
    const rels = [
      { id: 'r9', memberId: 'A', relatedId: 'B', type: 'parent' },
    ];
    const plan = planRelationshipRewire('D', 'P', rels);
    expect(plan.rewire).toEqual([]);
    expect(plan.delete).toEqual([]);
  });

  it('mixed relationships stay consistent', () => {
    const rels = [
      { id: 'a1', memberId: 'D', relatedId: 'W', type: 'spouse' },
      { id: 'a2', memberId: 'K', relatedId: 'D', type: 'parent' },
      { id: 'a3', memberId: 'D', relatedId: 'K', type: 'child' }, // duplicate after rewiring a2
      { id: 'a4', memberId: 'P', relatedId: 'W', type: 'spouse' }, // already present, a1 duplicated
      { id: 'a5', memberId: 'P', relatedId: 'D', type: 'spouse' }, // edge internal
    ];
    const plan = planRelationshipRewire('D', 'P', rels);
    expect(plan.rewire.sort()).toEqual(['a2']);
    expect(plan.delete.sort()).toEqual(['a1', 'a3', 'a5']);
  });
});

describe('planEventReassign (v390)', () => {
  it('all duplicate events are moved with no deletion', () => {
    const events = [
      { id: 'e1', memberId: 'D', type: 'BIRT' },
      { id: 'e2', memberId: 'D', type: 'MARR' },
    ];
    expect(planEventReassign(events)).toEqual(['e1', 'e2']);
  });

  it('with no events the plan is empty', () => {
    expect(planEventReassign([])).toEqual([]);
  });
});
