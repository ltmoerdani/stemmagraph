// S-14 bug class regression: child-type relation direction (S-15 AC-4d).
//
// Context: five variants of the UI child type (biological_child, step_child,
// adopted_child, grandchild, great_grandchild) by addMemberWithRelationship
// stored as a 'parent' edge with memberId = the target parent and
// relatedId = the new member (direction reversal, QA put-1 Finding-2 fix), so
// hydration and export build parentChild correctly.
//
// Honest recorded limitation: the function mapping UI variants to adapter types
// (mapRelationshipType) and its generation offset live as an internal function in
// src/store/familyStore.ts, is not exported, and that module is coupled to zustand
// plus adapters so it is not a pure module that a node unit test may import.
// Per the task direction, the store is NOT refactored for tests. The end-to-end
// relation direction path is already permanently guarded by the
// scripts/verify-s14-roundtrip.mjs harness
// (npm run verify part). What is tested purely in this file is the direction
// inversion contract at the final consumer layer that is imported: the GEDCOM mapper.
//
// Two invariants:
// 1. A 'parent' edge (memberId = parent, relatedId = child) written by the S-14
//    fix is recognized by the mapper: the child becomes CHIL with FAMC, the parent FAMS.
// 2. The reversed 'child' edge (memberId = child, relatedId = parent) produces
//    byte-identical output to the same-direction 'parent' edge: two write
//    directions with the same meaning must not yield different topology.

import { describe, expect, it } from 'vitest'
import { exportGedcom70 } from './exportGedcom70'
import type { FamilyMemberRecord, MemberRelationship } from '../adapters/types'

const EXPORTED_AT = new Date('2026-08-22T00:00:00Z')

/** The five UI type variants that the S-14 fix reverses into a parent edge. */
const CHILD_UI_VARIANTS = [
  'biological_child',
  'step_child',
  'adopted_child',
  'grandchild',
  'great_grandchild',
] as const

function twoPersonTree(members: FamilyMemberRecord[], relationships: MemberRelationship[]) {
  return exportGedcom70({ members, relationships, exportedAt: EXPORTED_AT })
}

function parentChildMembers(): FamilyMemberRecord[] {
  // Ids chosen so the sort order places the parent as I1 and
  // the child as I2 (INDI xrefs are numbered by ascending id).
  return [
    {
      id: 'a',
      treeId: 'tree-1',
      name: 'Orang Tua',
      birthDate: '1 JAN 1970',
      gender: 'female',
      isAlive: true,
      generation: 1,
      maritalStatus: 'single',
    },
    {
      id: 'b',
      treeId: 'tree-1',
      name: 'Anggota Baru',
      birthDate: '1 JAN 2000',
      gender: 'male',
      isAlive: true,
      generation: 2,
      maritalStatus: 'single',
    },
  ]
}

describe('child relation direction contract (S-14 regression)', () => {
  it.each(CHILD_UI_VARIANTS)(
    'variant %s: a parent->child parent edge forms CHIL with FAMC on the child',
    (variant) => {
      const members = parentChildMembers()
      // The edge shape the store writes after the S-14 fix for this variant:
      // direction reversed, memberId is always the target parent.
      const relationships: MemberRelationship[] = [
        { id: `rel-${variant}`, treeId: 'tree-1', memberId: 'a', relatedId: 'b', type: 'parent' },
      ]
      const { gedcom, stats } = twoPersonTree(members, relationships)
      expect(stats.individuals).toBe(2)
      expect(stats.families).toBe(1)
      expect(gedcom).toContain('0 @F1@ FAM')
      expect(gedcom).toContain('1 CHIL @I2@')
      expect(gedcom).toContain('1 FAMC @F1@')
      expect(gedcom).toContain('1 FAMS @F1@')
    },
  )

  it('child edge (child->parent) is byte-equivalent to the parent edge (parent->child)', () => {
    const members = parentChildMembers()
    const forward = twoPersonTree(members, [
      { id: 'r-forward', treeId: 'tree-1', memberId: 'a', relatedId: 'b', type: 'parent' },
    ])
    const inverse = twoPersonTree(members, [
      { id: 'r-inverse', treeId: 'tree-1', memberId: 'b', relatedId: 'a', type: 'child' },
    ])
    expect(inverse.gedcom).toBe(forward.gedcom)
    expect(inverse.stats).toEqual(forward.stats)
  })

  it('child and parent edges of the same couple do not duplicate the FAM', () => {
    const members = parentChildMembers()
    const { gedcom, stats } = twoPersonTree(members, [
      { id: 'r-parent', treeId: 'tree-1', memberId: 'a', relatedId: 'b', type: 'parent' },
      { id: 'r-child', treeId: 'tree-1', memberId: 'b', relatedId: 'a', type: 'child' },
    ])
    expect(stats.families).toBe(1)
    expect((gedcom.match(/0 @F\d+@ FAM/g) ?? []).length).toBe(1)
    expect((gedcom.match(/1 CHIL @I2@/g) ?? []).length).toBe(1)
  })

  it('a relation between a member and itself (self loop) forms no FAM', () => {
    const members = parentChildMembers()
    const { stats } = twoPersonTree(members, [
      { id: 'r-self', treeId: 'tree-1', memberId: 'a', relatedId: 'a', type: 'parent' },
    ])
    expect(stats.families).toBe(0)
  })
})
