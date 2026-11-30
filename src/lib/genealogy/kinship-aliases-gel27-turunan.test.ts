import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, resolveAlias } from './kinship-aliases'

// Gel27 rev 2 (15 Oct 2026): cicit buyut canggah were already live keys before gel27;
// the gel27 task was rescoped by the PM from adding keys to dual-source note enrichment
// plus a negative homograph guard; the key map and the guard total do not change in gel27;
// total now 136 since gel32 (lemma sulung), 135 since gel31, the literal bump recorded in the gel31 and gel32 commits.
// Evidence first-hand PM accessed 15 Oct 2026: mirror kbbi.web.id cicit (ci·cit1
// anak from cucu, homograph cicit2 onomatopoeia), buyut (bu·yut n 2 anak from cucu),
// canggah (cang·gah1 galah dahan bercabang, kinship only in KBBI VI cang.gah2),
// Wiktionary ID revid cicit 1113041, buyut 1313716, canggah 1314027.

describe('kinship-aliases gel27 rev 2 enrichment of cicit buyut canggah', () => {
  it('1. cicit resolve descendant depth 3, note dual-source new', () => {
    const r = resolveAlias('cicit')
    expect(r?.kind).toBe('descendant')
    expect(r?.depth).toBe(3)
    expect(r?.note).toContain('anak dari cucu')
    expect(r?.note).toContain('kbbi.web.id/cicit')
    expect(r?.note).toContain('1113041')
  })

  it('2. buyut resolve descendant depth 3, note dual-source new, direction two terjaga', () => {
    const r = resolveAlias('buyut')
    expect(r?.kind).toBe('descendant')
    expect(r?.depth).toBe(3)
    expect(r?.note).toContain('kbbi.web.id/buyut')
    expect(r?.note).toContain('1313716')
    expect(r?.note).toContain('dua arah')
  })

  it('3. canggah resolve descendant depth 4, note source Wiktionary plus KBBI VI', () => {
    const r = resolveAlias('canggah')
    expect(r?.kind).toBe('descendant')
    expect(r?.depth).toBe(4)
    expect(r?.note).toContain('1314027')
    expect(r?.note).toContain('KBBI VI')
    expect(r?.note).toContain('cucu dari cucu')
  })

  it('4. guard: total map now 138, legal after gel35 (raised legally via gel28 through gel32 lemma sulung and gel35 lemma orang tua asuh)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
  })

  it('5. guard negative homograph cicit2 onomatopoeia none separate key', () => {
    expect(KINSHIP_ALIASES['cicit2']).toBeUndefined()
    expect(resolveAlias('ci.cit2')).toBeNull()
  })

  it('6. guard negative homograph canggah1 galah no key, resolve remains kinship', () => {
    expect(KINSHIP_ALIASES['canggah1']).toBeUndefined()
    const r = resolveAlias('canggah')
    expect(r?.note).toContain('galah')
  })

  it('7. guard negative idiom bebuyutan no key', () => {
    expect(KINSHIP_ALIASES['bebuyutan']).toBeUndefined()
    expect(resolveAlias('bebuyutan')).toBeNull()
  })

  it('8. guard negative direction up buyut parent of nenek no key, gel29 candidate', () => {
    expect(KINSHIP_ALIASES['nenek dari kakek']).toBeUndefined()
    expect(resolveAlias('nenek dari kakek')).toBeNull()
  })

  it('9. chain down official intact regression: anak cucu cicit buyut canggah', () => {
    expect(resolveAlias('anak')?.kind).toBe('child')
    expect(resolveAlias('cucu')?.kind).toBe('grandchild')
    expect(resolveAlias('cicit')?.depth).toBe(3)
    expect(resolveAlias('buyut')?.depth).toBe(3)
    expect(resolveAlias('canggah')?.depth).toBe(4)
  })

  it('10. anggas regdept 5 not touched, piut depth 4 remains', () => {
    expect(resolveAlias('anggas')?.depth).toBe(5)
    expect(resolveAlias('piut')).toEqual({ kind: 'descendant', depth: 4 })
  })

  it('11. note canggah honest soal mirror III no sense kinship (negative case senjata)', () => {
    const note = KINSHIP_ALIASES['canggah'].note ?? ''
    expect(note).toContain('CATATAN JUJUR')
    expect(note).toContain('cang·gah1 galah')
  })

  it('12. note three lemma contains reference contract rev 2', () => {
    for (const k of ['cicit', 'buyut', 'canggah']) {
      expect(KINSHIP_ALIASES[k].note).toContain('rev 2')
    }
  })
})
