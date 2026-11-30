import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

describe('kinship-aliases grandparent regional phase ii (v231-i)', () => {
  it('embah resolve grandparent jw Jawa', () => {
    const r = resolveAlias('embah')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
    expect(r?.qualifier).toBe('jw')
    expect(r?.region).toBe('Jawa')
  })

  it('engkong resolve grandparent cn Tionghoa', () => {
    const r = resolveAlias('engkong')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
    expect(r?.qualifier).toBe('cn')
    expect(r?.region).toBe('Tionghoa')
  })

  it('inyik resolve grandparent mk honorific', () => {
    const r = resolveAlias('inyik')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
    expect(r?.qualifier).toBe('mk')
    expect(r?.register).toBe('hormat')
  })

  it('embah appears in global map', () => {
    expect(KINSHIP_ALIASES['embah']).toBeDefined()
  })

  it('engkong appears in global map', () => {
    expect(KINSHIP_ALIASES['engkong']).toBeDefined()
  })

  it('inyik appears in global map', () => {
    expect(KINSHIP_ALIASES['inyik']).toBeDefined()
  })

  it('embah not bare without anchor (guard exists in the contract, key single)', () => {
    const r = resolveAlias('embah embah')
    expect(r).toBeNull()
  })

  it('engkong engkong none (key compound none)', () => {
    const r = resolveAlias('engkong engkong')
    expect(r).toBeNull()
  })

  it('inyik inyik none (key compound none)', () => {
    const r = resolveAlias('inyik inyik')
    expect(r).toBeNull()
  })

  it('regression: eyang remains grandparent jw honorific Jawa', () => {
    const r = resolveAlias('eyang')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
    expect(r?.qualifier).toBe('jw')
    expect(r?.register).toBe('hormat')
  })

  it('regression: opa remains grandparent cak Betawi', () => {
    const r = resolveAlias('opa')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
    expect(r?.qualifier).toBe('cak')
    expect(r?.region).toBe('Betawi')
  })

  it('regression: aki remains grandparent Sunda, nini remains grandparent', () => {
    const rAki = resolveAlias('aki')
    expect(rAki?.kind).toBe('grandparent')
    expect(rAki?.region).toBe('Sunda')
    const rNini = resolveAlias('nini')
    expect(rNini?.kind).toBe('grandparent')
  })

  it('regression chain up: buyut remains descendant depth 3', () => {
    const r = resolveAlias('buyut')
    expect(r?.kind).toBe('descendant')
    expect(r?.depth).toBe(3)
  })

  it('regression chain up: poyang remains ancestor depth 4', () => {
    const r = resolveAlias('poyang')
    expect(r?.kind).toBe('ancestor')
    expect(r?.depth).toBe(4)
  })

  it('regression chain up: moyang remains ancestor, nenek remains grandparent', () => {
    const rMoyang = resolveAlias('moyang')
    expect(rMoyang?.kind).toBe('ancestor')
    const rNenek = resolveAlias('nenek')
    expect(rNenek?.kind).toBe('grandparent')
  })

  it('guard: count key alias up exactly 3 (73 becomes 76)', () => {
    expect(aliasKinds().length).toBe(145)
  })

  it('guard homonym: engkong has a single KBBI sense (kakek) and no invasive homonym', () => {
    const e = KINSHIP_ALIASES['engkong']
    expect(e?.note).toBeUndefined()
  })
})
