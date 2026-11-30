import { describe, expect, it } from 'vitest'
import { applyMemberVisibility, redactMember } from './member-redaction'
import type { RedactableMember } from './member-redaction'

/**
 * v261-i privacy read wiring: member redaction based on relationship
 * visibility. Ordered v260-i rules: self > deceased > consent shared > core
 * kin name-only > everything else hidden. The name-only shape is the exact
 * subset; hidden is null; full returns the input object intact.
 */

function member(overrides: Partial<RedactableMember> = {}): RedactableMember {
  return {
    id: 'm1',
    treeId: 't1',
    name: 'Budi',
    isAlive: true,
    privacyStatus: null,
    generation: 2,
    gender: 'male',
    ...overrides,
  } as RedactableMember
}

const NAME_ONLY_KEYS = ['id', 'treeId', 'name', 'isAlive', 'generation', 'gender']

describe('member-redaction applyMemberVisibility (v261-i)', () => {
  it('1. rule 1: self is ALWAYS full, the input object intact with no redaction', () => {
    const m = member({ privacyStatus: 'private' })
    const out = applyMemberVisibility(m, 'self')
    expect(out).toBe(m)
  })

  it('2. rule 2: deceased is ALWAYS full even when other and private', () => {
    const m = member({ isAlive: false, privacyStatus: 'private' })
    expect(applyMemberVisibility(m, 'other')).toBe(m)
  })

  it('3. rule 3: consent shared is ALWAYS full on a living non-self', () => {
    const m = member({ privacyStatus: 'shared' })
    expect(applyMemberVisibility(m, 'other')).toBe(m)
  })

  it('4. rule 4: living private, core-kin partner = exact name-only subset', () => {
    const out = applyMemberVisibility(member({ privacyStatus: 'private' }), 'partner')
    expect(out).not.toBeNull()
    expect(Object.keys(out as object).sort()).toEqual([...NAME_ONLY_KEYS].sort())
    expect(out).toMatchObject({ id: 'm1', treeId: 't1', name: 'Budi', isAlive: true, generation: 2, gender: 'male' })
  })

  it('5. rule 4: living private, child = name-only', () => {
    const out = applyMemberVisibility(member(), 'child')
    expect(out).toMatchObject({ name: 'Budi', generation: 2 })
    expect(out).not.toHaveProperty('nickname')
  })

  it('6. rule 4: living private, parent = name-only', () => {
    const out = applyMemberVisibility(member(), 'parent')
    expect(out).not.toBeNull()
    expect((out as { name: string }).name).toBe('Budi')
  })

  it('7. rule 4: living private, sibling = hidden null', () => {
    expect(applyMemberVisibility(member(), 'sibling')).toBeNull()
  })

  it('8. rule 4: living WITHOUT status (null) = hidden for other', () => {
    expect(applyMemberVisibility(member({ privacyStatus: null }), 'other')).toBeNull()
  })

  it('9. rule 4: an unknown living status is treated as private, hidden for other', () => {
    expect(applyMemberVisibility(member({ privacyStatus: 'weird' as string }), 'other')).toBeNull()
  })

  it('10. combination: living private, null generation and gender still give a complete name-only with null', () => {
    const out = applyMemberVisibility(member({ generation: null, gender: null }), 'partner')
    expect(out).toMatchObject({ generation: null, gender: null, name: 'Budi' })
  })

  it('11. combination: deceased wins over the hidden sibling relation', () => {
    const m = member({ isAlive: false })
    expect(applyMemberVisibility(m, 'sibling')).toBe(m)
  })

  it('12. combination: consent shared wins over the sibling relation on a living member', () => {
    const m = member({ privacyStatus: 'shared' })
    expect(applyMemberVisibility(m, 'sibling')).toBe(m)
  })

  it('13. redactMember explicit: full = input object, hidden = null', () => {
    const m = member()
    expect(redactMember(m, 'full')).toBe(m)
    expect(redactMember(m, 'hidden')).toBeNull()
  })

  it('14. redactMember name-only: exact six-field subset, other fields dropped', () => {
    const out = redactMember(member(), 'name-only')
    expect(Object.keys(out as object).sort()).toEqual([...NAME_ONLY_KEYS].sort())
  })
})
