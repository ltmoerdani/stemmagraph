// Unit test for the pure assoForm module (v468): association form
// validation mirroring the GEDCOM 7.0.18 spec contract (ROLE {1:1},
// VOID+PHRASE for a person outside the tree, labels without xref).

import { describe, expect, it } from 'vitest'
import {
  validateAssoForm,
  buildAssociation,
  assoLabel,
  ASSO_ROLE_OPTIONS,
} from './assoForm'
import { ASSO_ROLE_VALUES } from './assoRole'
import type { AssoFormInput } from './assoForm'

function baseInput(overrides: Partial<AssoFormInput> = {}): AssoFormInput {
  return {
    person: { id: 'm2', name: 'Siti Aminah' },
    outsideTree: false,
    outsideName: '',
    role: 'WITN',
    rolePhrase: '',
    ...overrides,
  }
}

describe('validateAssoForm (AC2 ROLE required)', () => {
  it('rejects saving without ROLE with a clear message', () => {
    const res = validateAssoForm(baseInput({ role: '' }))
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.includes('Role is required'))).toBe(true)
  })

  it('passes when an enum ROLE is filled and an existing person is selected', () => {
    const res = validateAssoForm(baseInput())
    expect(res.ok).toBe(true)
    expect(res.errors).toEqual([])
  })

  it('role OTHER without a role PHRASE is rejected', () => {
    const res = validateAssoForm(baseInput({ role: 'OTHER', rolePhrase: '  ' }))
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.includes('OTHER requires a phrase'))).toBe(true)
  })

  it('role OTHER with a role PHRASE passes', () => {
    const res = validateAssoForm(
      baseInput({ role: 'OTHER', rolePhrase: 'Teacher' }),
    )
    expect(res.ok).toBe(true)
  })

  it('outside-tree person mode without a name is rejected', () => {
    const res = validateAssoForm(
      baseInput({ outsideTree: true, person: null, outsideName: '' }),
    )
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.includes('outside the tree'))).toBe(true)
  })

  it('existing mode without a selected person is rejected (AC1)', () => {
    const res = validateAssoForm(baseInput({ person: null }))
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.includes('Select a person'))).toBe(true)
  })
})

describe('buildAssociation (AC1 AC3)', () => {
  it('an existing person yields the person id as xref, not a new person', () => {
    const asso = buildAssociation(baseInput())
    expect(asso.xref).toBe('m2')
    expect(asso.role).toBe('WITN')
    expect(asso.roleResolved.known).toBe(true)
  })

  it('outside-tree person mode mirrors the official spec example (AC3)', () => {
    const asso = buildAssociation(
      baseInput({
        outsideTree: true,
        person: null,
        outsideName: 'Mr Stockdale',
        role: 'OTHER',
        rolePhrase: 'Teacher',
      }),
    )
    expect(asso.xref).toBeNull()
    expect(asso.role).toBe('OTHER')
    expect(asso.phrase).toBe('Mr Stockdale')
    expect(asso.roleResolved.value).toBe('OTHER')
  })

  it('existing role OTHER stores the role phrase', () => {
    const asso = buildAssociation(
      baseInput({ role: 'OTHER', rolePhrase: 'Godparent' }),
    )
    expect(asso.xref).toBe('m2')
    expect(asso.role).toBe('OTHER')
    expect(asso.phrase).toBe('Godparent')
  })
})

describe('assoLabel (AC4 xref never visible)', () => {
  it('existing person label uses the name, not @I1@', () => {
    const asso = buildAssociation(baseInput())
    const label = assoLabel(asso, (id) => (id === 'm2' ? 'Siti Aminah' : undefined))
    expect(label).toBe('Siti Aminah')
    expect(label).not.toContain('@')
  })

  it('@VOID@ label uses the stored name PHRASE', () => {
    const asso = buildAssociation(
      baseInput({
        outsideTree: true,
        person: null,
        outsideName: 'Mr Stockdale',
        role: 'OTHER',
        rolePhrase: 'Teacher',
      }),
    )
    const label = assoLabel(asso, () => undefined)
    expect(label).toBe('Mr Stockdale')
    expect(label).not.toContain('@VOID@')
  })

  it('an unknown xref still never shows the raw xref', () => {
    const asso = buildAssociation(baseInput())
    const label = assoLabel(asso, () => undefined)
    expect(label).toBe('Unknown person')
    expect(label).not.toContain('m2')
  })
})

describe('ASSO_ROLE_OPTIONS', () => {
  it('inherits the 15 spec enum values for the UI dropdown', () => {
    expect(ASSO_ROLE_OPTIONS).toEqual(ASSO_ROLE_VALUES)
    expect(ASSO_ROLE_OPTIONS).toHaveLength(15)
  })
})
