import { describe, expect, it } from 'vitest'
import { aliasKinds, resolveAlias } from './kinship-aliases'

describe('kinship aliases phase III: six entry collective counterpart nenek moyang', () => {
  it('karuhun mapped as ancestor', () => {
    expect(resolveAlias('karuhun')).toEqual({ kind: 'ancestor' })
  })

  it('indu mapped as ancestor', () => {
    expect(resolveAlias('indu')).toEqual({ kind: 'ancestor' })
  })

  it('opo mapped as ancestor', () => {
    expect(resolveAlias('opo')).toEqual({ kind: 'ancestor' })
  })

  it('umbu mapped as ancestor', () => {
    expect(resolveAlias('umbu')).toEqual({ kind: 'ancestor' })
  })

  it('zatua mapped as ancestor', () => {
    expect(resolveAlias('zatua')).toEqual({ kind: 'ancestor' })
  })

  it('pitarah mapped as ancestor', () => {
    expect(resolveAlias('pitarah')).toEqual({ kind: 'ancestor' })
  })

  it('regression: "Nenek Moyang" remains kind ancestor', () => {
    expect(resolveAlias('Nenek Moyang')?.kind).toBe('ancestor')
  })

  it('eyang has honorific register and region Jawa', () => {
    const entry = resolveAlias('eyang')
    expect(entry?.register).toBe('hormat')
    expect(entry?.region).toBe('Jawa')
  })

  it('aki has region Sunda and kind grandparent', () => {
    const entry = resolveAlias('aki')
    expect(entry?.region).toBe('Sunda')
    expect(entry?.kind).toBe('grandparent')
  })

  it('regression standard: kakek remains grandparent without a region', () => {
    const entry = resolveAlias('kakek')
    expect(entry?.kind).toBe('grandparent')
    expect(entry?.region).toBeUndefined()
  })

  it('note homonym intact for nini and datuk', () => {
    expect(resolveAlias('nini')?.note).toContain('homonim')
    expect(resolveAlias('datuk')?.note).toContain('homonim')
  })

  it('aliasKinds contains karuhun and pitarah', () => {
    const kinds = aliasKinds()
    expect(kinds).toContain('karuhun')
    expect(kinds).toContain('pitarah')
  })
})
