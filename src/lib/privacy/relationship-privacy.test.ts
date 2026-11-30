import { describe, expect, it } from 'vitest'
import {
  resolveRelationshipVisibility,
  type RelationshipVisibility,
  type ViewerRelation,
} from './relationship-privacy'

/**
 * v260-STG-RELATIONSHIP-PRIVACY phase i (PURE).
 * Resolution rules: self > deceased > consent shared > core relations name-only
 * > everything else hidden. The safe default is consistent with
 * living-privacy.ts and exportPrivacyGate.ts. Phase i has no wiring.
 */

describe('relationship-privacy resolveRelationshipVisibility (v260 phase i)', () => {
  it('1. rule 1: self is ALWAYS full, even when private and living', () => {
    expect(
      resolveRelationshipVisibility({ viewerRelation: 'self', privacyStatus: 'private', isAlive: true }),
    ).toBe<RelationshipVisibility>('full')
  })

  it('2. rule 1 boundary case: self is ALWAYS full also when privacyStatus is null', () => {
    expect(
      resolveRelationshipVisibility({ viewerRelation: 'self', privacyStatus: null, isAlive: true }),
    ).toBe('full')
  })

  it('3. rule 2: deceased ALWAYS wins as full over private', () => {
    expect(
      resolveRelationshipVisibility({ viewerRelation: 'other', privacyStatus: 'private', isAlive: false }),
    ).toBe('full')
  })

  it('4. rule 2 boundary case: deceased wins over an other viewerRelation whatever the status', () => {
    expect(
      resolveRelationshipVisibility({ viewerRelation: 'sibling', isAlive: false }),
    ).toBe('full')
  })

  it('5. rule 3: consent shared is ALWAYS full on a living non-self', () => {
    expect(
      resolveRelationshipVisibility({ viewerRelation: 'sibling', privacyStatus: 'shared', isAlive: true }),
    ).toBe('full')
  })

  it('6. rule 3: consent shared wins over hidden sibling and hidden other', () => {
    expect(
      resolveRelationshipVisibility({ viewerRelation: 'other', privacyStatus: 'shared', isAlive: true }),
    ).toBe('full')
  })

  it('7. rule 4: living private to partner = name-only', () => {
    expect(
      resolveRelationshipVisibility({ viewerRelation: 'partner', privacyStatus: 'private', isAlive: true }),
    ).toBe('name-only')
  })

  it('8. rule 4: living private to child = name-only', () => {
    expect(
      resolveRelationshipVisibility({ viewerRelation: 'child', privacyStatus: 'private', isAlive: true }),
    ).toBe('name-only')
  })

  it('9. rule 4: living private to parent = name-only', () => {
    expect(
      resolveRelationshipVisibility({ viewerRelation: 'parent', privacyStatus: 'private', isAlive: true }),
    ).toBe('name-only')
  })

  it('10. rule 4: living private to sibling = hidden (sibling is NOT core kin in phase i)', () => {
    expect(
      resolveRelationshipVisibility({ viewerRelation: 'sibling', privacyStatus: 'private', isAlive: true }),
    ).toBe('hidden')
  })

  it('11. rule 4: living private to other = hidden', () => {
    expect(
      resolveRelationshipVisibility({ viewerRelation: 'other', privacyStatus: 'private', isAlive: true }),
    ).toBe('hidden')
  })

  it('12. rule 5: a null living privacyStatus is treated as private, result name-only for partner', () => {
    expect(
      resolveRelationshipVisibility({ viewerRelation: 'partner', privacyStatus: null, isAlive: true }),
    ).toBe('name-only')
  })

  it('13. rules 5 and 6: living without a status and an unknown status are treated as private', () => {
    // undefined (absent) falls to the private path.
    expect(
      resolveRelationshipVisibility({ viewerRelation: 'child', isAlive: true }),
    ).toBe('name-only')
    // An unknown value is forced with an any type to prove the runtime path.
    const unknown = 'classified' as unknown as ViewerRelation
    expect(
      resolveRelationshipVisibility({ viewerRelation: 'partner', privacyStatus: 'classified' as unknown as 'shared' | 'private' | null, isAlive: true }),
    ).toBe('name-only')
    expect(unknown).toBe('classified')
  })
})
