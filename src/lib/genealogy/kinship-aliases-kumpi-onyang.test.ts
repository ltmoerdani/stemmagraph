import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, KINSHIP_ALIASES_REGIONAL, resolveAlias } from './kinship-aliases'

describe('kinship-aliases kumpi (v230-i, kind ancestor, region Jakarta, gender-neutral)', () => {
  it('entry kumpi registered with four field', () => {
    const e = KINSHIP_ALIASES.kumpi
    expect(e).toBeDefined()
    expect(e.kind).toBe('ancestor')
    expect(e.region).toBe('Jakarta')
    expect((e.note ?? '').length).toBeGreaterThan(30)
  })

  it('kumpi resolve via resolveAlias without and with argument', () => {
    expect(resolveAlias('kumpi')?.kind).toBe('ancestor')
    expect(resolveAlias('Kumpi ')?.region).toBe('Jakarta')
  })

  it('note contains anchor KBBI VI and gender-neutral', () => {
    const note = resolveAlias('kumpi')?.note ?? ''
    expect(note).toContain('KBBI VI')
    expect(note).toContain('gender-netral')
  })

  it('negative homonym kum.pi2: note does not contain sense karung or terasi as mapping', () => {
    const note = resolveAlias('kumpi')?.note ?? ''
    expect(note).toContain('karung daun nipah')
    expect(note).toContain('tidak dipetakan')
  })

  it('negative direction: kumpi without depth explicit, consistent pattern moyang', () => {
    expect(KINSHIP_ALIASES.kumpi.depth).toBeUndefined()
    expect(KINSHIP_ALIASES.moyang.depth).toBeUndefined()
  })

  it('normalization capitalization and space remains resolve', () => {
    expect(resolveAlias('KUMPI')?.kind).toBe('ancestor')
  })
})

describe('kinship-aliases onyang (v230-i, kind ancestor, archaic)', () => {
  it('entry onyang registered kind ancestor without a region', () => {
    const e = KINSHIP_ALIASES.onyang
    expect(e).toBeDefined()
    expect(e.kind).toBe('ancestor')
    expect(e.region).toBeUndefined()
    expect(e.depth).toBeUndefined()
  })

  it('onyang resolve full', () => {
    expect(resolveAlias('onyang')?.kind).toBe('ancestor')
    expect(resolveAlias(' Onyang')?.kind).toBe('ancestor')
  })

  it('note contains label archaic and TWO INSTITUTIONAL ANCHORS, honest status no source third', () => {
    const note = resolveAlias('onyang')?.note ?? ''
    expect(note).toContain('ark')
    expect(note).toContain('KBBI VI')
    expect(note).toContain('nihil sumber akademik independen ketiga')
  })

  it('regression: karuhun, pitarah, leluhur and moyang remain ancestors, intact', () => {
    expect(resolveAlias('karuhun')?.kind).toBe('ancestor')
    expect(resolveAlias('pitarah')?.kind).toBe('ancestor')
    expect(resolveAlias('leluhur')?.kind).toBe('ancestor')
    expect(resolveAlias('moyang')?.kind).toBe('ancestor')
  })

  it('regression chain up: buyut depth 3 and poyang depth 4 remains', () => {
    expect(resolveAlias('buyut')?.depth).toBe(3)
    expect(resolveAlias('poyang')?.depth).toBe(4)
  })

  it('regression phrase: nenek moyang remains phrase ancestor, kumpi and onyang do not change it', () => {
    expect(resolveAlias('nenek moyang')?.kind).toBe('ancestor')
  })

  it('negative: onyang absent from the regional map for Toba and Karo, with the entry living in the global map', () => {
    expect(KINSHIP_ALIASES_REGIONAL.Toba['onyang']).toBeUndefined()
    expect(KINSHIP_ALIASES_REGIONAL.Karo['onyang']).toBeUndefined()
    expect(KINSHIP_ALIASES_REGIONAL.Simalungun['onyang']).toBeUndefined()
  })
})
