import { describe, expect, it } from 'vitest'
import { resolveViewerRelation } from './viewer-relation'

/**
 * v261-i privacy read wiring: email-based viewer relation resolution.
 * Rules: a matching email to the target = self; spouse = partner both ways;
 * parent and child follow the row direction (memberId is the parent of
 * relatedId); sibling is symmetric; an unknown type value is ignored; an empty
 * email, no match, or ambiguity = other (conservative).
 */

const members = [
  { id: 'viewer', email: 'VIEWER@Example.com' },
  { id: 'target', email: 'target@example.com' },
  { id: 'stranger', email: 'stranger@example.com' },
  { id: 'dup1', email: 'dup@example.com' },
  { id: 'dup2', email: 'dup@example.com' },
]

function rel(memberId: string, type: string, relatedId: string) {
  return { memberId, relatedId, type }
}

describe('viewer-relation resolveViewerRelation (v261-i)', () => {
  it('1. self: the viewer email matches the same target', () => {
    expect(
      resolveViewerRelation({ viewerEmail: 'viewer@example.com', members, relationships: [], targetMemberId: 'viewer' }),
    ).toBe('self')
  })

  it('2. partner: type spouse maps to partner, symmetric both ways', () => {
    expect(
      resolveViewerRelation({ viewerEmail: 'viewer@example.com', members, relationships: [rel('viewer', 'spouse', 'target')], targetMemberId: 'target' }),
    ).toBe('partner')
    expect(
      resolveViewerRelation({ viewerEmail: 'viewer@example.com', members, relationships: [rel('target', 'spouse', 'viewer')], targetMemberId: 'target' }),
    ).toBe('partner')
  })

  it('3. child: a type child row with memberId viewer means the viewer is a child of the target', () => {
    expect(
      resolveViewerRelation({ viewerEmail: 'viewer@example.com', members, relationships: [rel('viewer', 'child', 'target')], targetMemberId: 'target' }),
    ).toBe('child')
  })

  it('4. parent: reversed row direction, type child with relatedId viewer means the viewer is a parent of the target', () => {
    expect(
      resolveViewerRelation({ viewerEmail: 'viewer@example.com', members, relationships: [rel('target', 'child', 'viewer')], targetMemberId: 'target' }),
    ).toBe('parent')
  })

  it('5. parent: type parent with memberId viewer means the viewer is a parent of the target', () => {
    expect(
      resolveViewerRelation({ viewerEmail: 'viewer@example.com', members, relationships: [rel('viewer', 'parent', 'target')], targetMemberId: 'target' }),
    ).toBe('parent')
  })

  it('6. sibling: type sibling is symmetric', () => {
    expect(
      resolveViewerRelation({ viewerEmail: 'viewer@example.com', members, relationships: [rel('viewer', 'sibling', 'target')], targetMemberId: 'target' }),
    ).toBe('sibling')
    expect(
      resolveViewerRelation({ viewerEmail: 'viewer@example.com', members, relationships: [rel('target', 'sibling', 'viewer')], targetMemberId: 'target' }),
    ).toBe('sibling')
  })

  it('7. other: the viewer matches no member', () => {
    expect(
      resolveViewerRelation({ viewerEmail: 'ghost@example.com', members, relationships: [], targetMemberId: 'target' }),
    ).toBe('other')
  })

  it('8. other: empty or null email is conservative', () => {
    expect(resolveViewerRelation({ viewerEmail: '', members, relationships: [], targetMemberId: 'target' })).toBe('other')
    expect(resolveViewerRelation({ viewerEmail: null, members, relationships: [], targetMemberId: 'target' })).toBe('other')
  })

  it('9. other: ambiguous email, two members sharing an email', () => {
    expect(
      resolveViewerRelation({ viewerEmail: 'dup@example.com', members, relationships: [], targetMemberId: 'target' }),
    ).toBe('other')
  })

  it('10. other: foreign type values are ignored, no relation is recognized', () => {
    expect(
      resolveViewerRelation({ viewerEmail: 'viewer@example.com', members, relationships: [rel('viewer', 'grandparent', 'target'), rel('viewer', 'caretaker', 'target')], targetMemberId: 'target' }),
    ).toBe('other')
  })

  it('11. priority: partner wins when several relationships connect the viewer and the target', () => {
    expect(
      resolveViewerRelation({ viewerEmail: 'viewer@example.com', members, relationships: [rel('viewer', 'sibling', 'target'), rel('viewer', 'spouse', 'target'), rel('viewer', 'parent', 'target')], targetMemberId: 'target' }),
    ).toBe('partner')
  })

  it('12. normalization: email is matched case-insensitively and trimmed', () => {
    expect(
      resolveViewerRelation({ viewerEmail: '  Viewer@EXAMPLE.com ', members, relationships: [], targetMemberId: 'viewer' }),
    ).toBe('self')
  })
})
