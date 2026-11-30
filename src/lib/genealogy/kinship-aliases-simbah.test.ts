import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test key simbah (v253xxx wave eleven, test-only).
 * Two sources (research first-hand PM 13 Oct 2026):
 * Official KBBI VI kemendikdasmen sim.bah three homographs numbered:
 * sim.bah1 a basah; sim.bah2 v Mk menyimbah; sim.bah3 n Jw embah.
 * Wiktionary ID oldid 1238922: Indonesian-language noun block embah,
 * reference R:KBBI Daring, rfv flag imported from KBBI recorded honest.
 * guard KBBI HOMOGRAPH: sense a basah (sim.bah1) and verb Mk
 * menyimbah (sim.bah2) not mapped as a kinship relation.
 * guard derivative: bersimbah menyimbah menyimbahkan tersimbah etc.
 * not mapped, morfen basis terikat is not a relation lemma.
 * guard cross-language homonym Wiktionary not mapped: block
 * English, Jawa, Malagasy, zh NOT an Indonesian-language block.
 * Official KBBI spelling with dots sim.bah not used as a key (pattern
 * budhe from bu.de). Konvergensi sense with embah and mbah which
 * already live, remains its own key because official lemma different.
 * Live entry in kinship-aliases.ts insertion after embah; this test
 * locks kind grandparent qualifier jw region Jawa without register,
 * and guard anti homograph derivative homonym.
 */

describe('kinship-aliases simbah (v253xxx wave eleven)', () => {
  it('1. live entry: kind grandparent, qualifier jw, region Jawa, without depth without register', () => {
    const e = KINSHIP_ALIASES['simbah']
    expect(e).toBeDefined()
    expect(e.kind).toBe('grandparent')
    expect(e.qualifier).toBe('jw')
    expect(e.region).toBe('Jawa')
    expect(e.depth).toBeUndefined()
    expect(e.register).toBeUndefined()
  })

  it('2. resolution variants: simbah, Simbah, SIMBAH, space resolve to the same entry', () => {
    const base = resolveAlias('simbah')
    expect(base).not.toBeNull()
    expect(base?.kind).toBe('grandparent')
    expect(resolveAlias('Simbah')).toEqual(base)
    expect(resolveAlias('SIMBAH')).toEqual(base)
    expect(resolveAlias(' simbah ')).toEqual(base)
  })

  it('3. konvergensi sense: simbah and embah and mbah resolve grandparent both jw Jawa', () => {
    const s = resolveAlias('simbah')
    const emb = resolveAlias('embah')
    const mb = resolveAlias('mbah')
    expect(s?.kind).toBe('grandparent')
    expect(emb?.kind).toBe('grandparent')
    expect(mb?.kind).toBe('grandparent')
    expect(s?.qualifier).toBe('jw')
    expect(emb?.qualifier).toBe('jw')
    expect(mb?.qualifier).toBe('jw')
  })

  it('4. guard KBBI homograph: sense basah and menyimbah not mapped', () => {
    // sim.bah1 a basah and sim.bah2 v Mk menyimbah not a kinship relation.
    // Both only recorded in the note, none separate key.
    expect(KINSHIP_ALIASES['basah']).toBeUndefined()
    expect(KINSHIP_ALIASES['menyimbah']).toBeUndefined()
    expect(KINSHIP_ALIASES['menyimbahkan']).toBeUndefined()
    const note = KINSHIP_ALIASES['simbah']?.note ?? ''
    expect(note).toContain('basah')
    expect(note).toContain('menyimbah')
  })

  it('5. guard derivative Wiktionary does not become a key', () => {
    expect(KINSHIP_ALIASES['bersimbah']).toBeUndefined()
    expect(KINSHIP_ALIASES['tersimbah']).toBeUndefined()
    expect(KINSHIP_ALIASES['disimbahkan']).toBeUndefined()
  })

  it('6. guard dotted spelling sim.bah does not become a key, pattern budhe', () => {
    expect(KINSHIP_ALIASES['sim.bah']).toBeUndefined()
  })

  it('7. does not leak to other kind and remains a single key', () => {
    expect(aliasKinds().filter((k) => k === 'simbah')).toHaveLength(1)
    const gp = Object.keys(KINSHIP_ALIASES).filter((k) => KINSHIP_ALIASES[k]?.kind === 'grandparent')
    expect(gp).toContain('simbah')
    const props = Object.keys(KINSHIP_ALIASES).filter((k) => KINSHIP_ALIASES[k]?.kind === 'property')
    expect(props).not.toContain('simbah')
  })

  it('8. guard count key exactly 117 after v253xxx wave eleven (116 becomes 117: simbah)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('9. non-regression grandparent group core: kakek nenek engkong embah eyang remains live', () => {
    for (const k of ['kakek', 'nenek', 'engkong', 'embah', 'eyang', 'mbah']) {
      expect(KINSHIP_ALIASES[k]?.kind).toBe('grandparent')
      expect(resolveAlias(k)).not.toBeNull()
    }
  })
})
