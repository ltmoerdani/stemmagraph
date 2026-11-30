import { describe, expect, it } from 'vitest'
import { aliasKinds, resolveAlias } from './kinship-aliases'

describe('kinship-aliases contains alias (v174-ii)', () => {
  it('dansanak resolve kind sibling', () => {
    const r = resolveAlias('dansanak')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
  })

  it('dansa-dansi resolve kind sibling', () => {
    const r = resolveAlias('dansa-dansi')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
  })

  it('dansanak and dansa-dansi result identical', () => {
    const a = resolveAlias('dansanak')
    const b = resolveAlias('dansa-dansi')
    expect(a).toEqual(b)
  })

  it('negative polysemy: father resolveAlias null', () => {
    expect(resolveAlias('ayah')).toBeNull()
  })

  it('negative: mother resolveAlias null', () => {
    expect(resolveAlias('ibu')).toBeNull()
  })

  it('mertua live since v253-vi: kind property', () => {
    const r = resolveAlias('mertua')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('property')
  })

  it('negative hyphen: nenek-moyang null (The key table uses a space, resolver does not split hyphen)', () => {
    expect(resolveAlias('nenek-moyang')).toBeNull()
  })

  it('nenek moyang remains resolve ancestor (not rusak by new entry)', () => {
    const r = resolveAlias('nenek moyang')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('ancestor')
  })

  it('dansanak not menabrak existing entry other (aliasKinds contains exactly 2 new key)', () => {
    const kinds = aliasKinds()
    expect(kinds).toContain('dansanak')
    expect(kinds).toContain('dansa-dansi')
    const newKeys = kinds.filter((k) => k === 'dansanak' || k === 'dansa-dansi')
    expect(newKeys).toHaveLength(2)
  })

  it('note second entry contains marker source', () => {
    const a = resolveAlias('dansanak')
    const b = resolveAlias('dansa-dansi')
    expect(a?.note).toContain('kbbi.web.id')
    expect(b?.note).toContain('kbbi.web.id')
  })

  it('roundtrip normalize space ekstra remains resolve', () => {
    const r = resolveAlias(' Dansanak ')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
  })

  it('kinship-alias other unchanged (example keponakan remains sibling-child)', () => {
    const r = resolveAlias('keponakan')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling-child')
  })
})
