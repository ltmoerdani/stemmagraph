import { describe, expect, it } from 'vitest'

import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

describe('alias younger sibling (v185-i)', () => {
  it('dik resolve to sibling depth 1', () => {
    const e = resolveAlias('dik')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
    expect(e?.depth).toBe(1)
  })

  it('Dik normalized case-insensitive', () => {
    const e = resolveAlias('Dik')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
    expect(e?.depth).toBe(1)
  })

  it("' dik ' with space ter-trim", () => {
    const e = resolveAlias(' dik ')
    expect(e).not.toBeNull()
    expect(e?.kind).toBe('sibling')
  })

  it('none homonym: resolveAlias dik single entry one sense', () => {
    const e = resolveAlias('dik')
    expect(e).not.toBeNull()
    expect(e?.note).toContain('satu makna nihil homonim')
    const keysDik = Object.keys(KINSHIP_ALIASES).filter((k) => k === 'dik')
    expect(keysDik).toEqual(['dik'])
  })

  it('negative: ariq none, unregistered', () => {
    expect(resolveAlias('ariq')).toBeNull()
  })

  it('negative: adhi none, unregistered', () => {
    expect(resolveAlias('adhi')).toBeNull()
  })

  it('negative: dhek none, unregistered', () => {
    expect(resolveAlias('dhek')).toBeNull()
  })

  it('negative: adina none, unregistered', () => {
    expect(resolveAlias('adina')).toBeNull()
  })

  it('negative: younger sibling base word not an alias registered', () => {
    expect(resolveAlias('adik')).toBeNull()
  })

  it('entry has note evidence cluster younger sibling', () => {
    const e = resolveAlias('dik')
    expect(e?.note).toContain('evidence notes/2026-09-28-evidence-stg-klaster-adik-pm')
  })

  it('aliasKinds contains dik', () => {
    const kinds = aliasKinds()
    expect(kinds).toContain('dik')
    const sorted = [...kinds].sort()
    expect(kinds).toEqual(sorted)
  })

  it('structure entry dik exactly 3 field kind depth note without a region', () => {
    const e = resolveAlias('dik')
    expect(e).not.toBeNull()
    expect(Object.keys(e as object).sort()).toEqual(['depth', 'kind', 'note'])
    expect(e?.note).toContain('KBBI VI')
  })
})
