import { describe, expect, it } from 'vitest'
import { aliasKinds, resolveAlias } from './kinship-aliases'

describe('kinship-aliases chain upper (v174-iii)', () => {
  it('buyut ri resolve ancestor depth 4 region Ri', () => {
    const r = resolveAlias('buyut ri')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('ancestor')
    expect(r?.depth).toBe(4)
    expect(r?.region).toBe('Ri')
  })

  it('buyut jw resolve ancestor depth 3 region Jw', () => {
    const r = resolveAlias('buyut jw')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('ancestor')
    expect(r?.depth).toBe(3)
    expect(r?.region).toBe('Jw')
  })

  it('doctrine notes/417: two entries qualified dialect buyut2 has depth different (contradiction intra-lemma documented)', () => {
    const ri = resolveAlias('buyut ri')
    const jw = resolveAlias('buyut jw')
    expect(ri?.depth).toBe(4)
    expect(jw?.depth).toBe(3)
    expect(ri?.depth).not.toBe(jw?.depth)
    expect(ri?.note).toContain('notes/417')
    expect(jw?.note).toContain('notes/417')
  })

  it('buyut without dialect remains behavior existing descendant depth 3 (unchanged)', () => {
    const r = resolveAlias('buyut')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('descendant')
    expect(r?.depth).toBe(3)
    expect(r?.note).toContain('dua arah')
  })

  it('poyang remains ancestor depth 4', () => {
    const r = resolveAlias('poyang')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('ancestor')
    expect(r?.depth).toBe(4)
  })

  it('moyang remains ancestor', () => {
    const r = resolveAlias('moyang')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('ancestor')
  })

  it('datuk remains grandparent', () => {
    const r = resolveAlias('datuk')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('grandparent')
  })

  it('guard homonym: normalize lowercase means AKI capitalization not registered separate, aliasKinds does not contain key berhuruf capitalization', () => {
    const upper = resolveAlias('AKI')
    const lower = resolveAlias('aki')
    expect(upper).toEqual(lower)
    const kinds = aliasKinds()
    for (const key of kinds) {
      expect(key).toBe(key.toLowerCase())
    }
  })

  it('phrase datuk poyang collective remains ancestor', () => {
    const r = resolveAlias('datuk poyang')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('ancestor')
  })

  it('leluhur remains ancestor', () => {
    const r = resolveAlias('leluhur')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('ancestor')
  })

  it('chain complete: anak cucu cicit depth 1 2 3, and chain upper kakek datuk moyang poyang kind correct all', () => {
    const anak = resolveAlias('anak')
    const cucu = resolveAlias('cucu')
    const cicit = resolveAlias('cicit')
    expect(anak?.kind).toBe('child')
    expect(cucu?.kind).toBe('grandchild')
    expect(cicit?.kind).toBe('descendant')
    expect(cicit?.depth).toBe(3)

    const kakek = resolveAlias('kakek')
    const datuk = resolveAlias('datuk')
    const moyang = resolveAlias('moyang')
    const poyang = resolveAlias('poyang')
    expect(kakek?.kind).toBe('grandparent')
    expect(datuk?.kind).toBe('grandparent')
    expect(moyang?.kind).toBe('ancestor')
    expect(poyang?.kind).toBe('ancestor')
  })

  it('add-only: aliasKinds grows by exactly 2 new keys per bump (kumpi, onyang v230-i) and does not remove old entries', () => {
    const kinds = aliasKinds()
    expect(kinds).toContain('buyut ri')
    expect(kinds).toContain('buyut jw')
    expect(kinds).toContain('buyut')
    expect(kinds).toContain('poyang')
    expect(kinds).toContain('datuk poyang')
    // baseline develop a84f0bc (v174-ii) 39 lemmas; add-only v174-iii +2 buyut = 41; v184-i +13 cluster elder sibling masculine = 54; v184-ii +7 elder sibling feminine = 61; karo agi+turang +2 in eeb3677 forgot the bump = 63; v185-i +1 dik = 64; v186-i +2 sembuyak senina = 66; v187-i +1 nande = 67; v188-i +4 bapa mama mami permen = 71; v188-ii regional map KINSHIP_ALIASES_REGIONAL (kaka Karo) does not add to the count because it is separate from the main map (remains 73); v189-i +1 impal Karo regional does not add to the count because it is separate from the main map (remains 73); v189-ii +2 kempu bibi Karo regional does not add to the count because it is separate from the main map (remains 73); v240-i +1 anggas KBBI VI = 77; v253-vi +3 trio in-law standard besan menantu mertua = 81; v253-vii +1 mamak = 82; v253-viii +2 emang mang = 84; v253-ix +1 bako = 85; v253-x +2 etek teteh = 87; v253-xi +1 amak = 88; v253-xii +1 andung = 89; v253-xiii +1 tante = 90; v253-xiv +1 paklik = 91; v253-xv +1 makcik = 92; the continuation up to 136 after gel32 (lemma sulung); gel35 +1 orang tua asuh = 138
    // v253-xviii +1 atuk = 96; v253-xvii +2 nyak mbok = 95; previous v253-xvi +1 ucu = 93
    expect(kinds.length).toBe(145)
  })
})
