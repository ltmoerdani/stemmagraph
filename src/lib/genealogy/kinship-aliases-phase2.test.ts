import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

describe('kinship-aliases phase ii (v174-i)', () => {
  it('aki resolve grandparent', () => {
    const r = resolveAlias('aki')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
  })

  it('sepupu kedua resolves to cousin', () => {
    const r = resolveAlias('sepupu kedua')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('cousin')
  })

  it('misan remains cousin qualifier sunda', () => {
    const r = resolveAlias('misan')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('cousin')
    expect(r?.qualifier).toBe('sunda')
  })

  it('sepupu remains cousin without a qualifier', () => {
    const r = resolveAlias('sepupu')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('cousin')
    expect(r?.qualifier).toBeUndefined()
  })

  it('phrase nenek moyang resolve ancestor', () => {
    const r = resolveAlias('nenek moyang')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('ancestor')
  })

  it('phrase datuk poyang resolve ancestor', () => {
    const r = resolveAlias('datuk poyang')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('ancestor')
  })

  it('poyang remains ancestor with note sense 2', () => {
    const r = resolveAlias('poyang')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('ancestor')
    expect(r?.note).toContain('makna 2')
  })

  it('buyut remains descendant depth 3 with note bidirectional (correction notes 412)', () => {
    const r = resolveAlias('buyut')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('descendant')
    expect(r?.depth).toBe(3)
    expect(r?.note).toContain('dua arah')
  })

  it('piut descendant depth 4', () => {
    const r = resolveAlias('piut')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('descendant')
    expect(r?.depth).toBe(4)
  })

  it('normalization: double space in Sepupu Kedua equals sepupu kedua', () => {
    const a = resolveAlias('Sepupu  Kedua')
    const b = resolveAlias('sepupu kedua')
    expect(a).not.toBeNull()
    expect(b).not.toBeNull()
    expect(a).toEqual(b)
  })

  it('normalization middle dot still works for lemma existing', () => {
    const a = resolveAlias('mo\u00B7yang')
    const b = resolveAlias('moyang')
    expect(a).not.toBeNull()
    expect(a).toEqual(b)
  })

  it('aliasKinds is sorted and contains aki and sepupu kedua', () => {
    const kinds = aliasKinds()
    const sorted = [...kinds].sort()
    expect(kinds).toEqual(sorted)
    expect(kinds).toContain('aki')
    expect(kinds).toContain('sepupu kedua')
  })
})

// Keep the KINSHIP_ALIASES export used in the test (regression guard for the object form)
it('KINSHIP_ALIASES contains new entry phase ii', () => {
  expect(KINSHIP_ALIASES['aki']).toBeDefined()
  expect(KINSHIP_ALIASES['sepupu kedua']).toBeDefined()
})
