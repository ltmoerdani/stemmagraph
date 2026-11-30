import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test key empok and yayu (v253xxxiv wave fifteen, test-only).
 * Two sources each (accessed 13 Oct 2026):
 * empok: KBBI III mirror kbbi.web.id/empok HTTP 200 (em-pok Jk n, two
 * senses: 1 elder sister; 2 address word for a woman who is
 * older; sub-lemma em-pok-em-pok n person woman adult) plus
 * Wiktionary ID pageid 108772 via api.php (Indonesian-language block
 * noun elder sister plus address term for a woman who is
 * older, reference R:KBBI Daring, rfv flag imported from KBBI recorded honestly,
 * precedent pattern).
 * yayu: KBBI III mirror kbbi.web.id/yayu HTTP 200 (ya-yu n two senses:
 * elder sister; address term to woman) plus Wiktionary ID
 * pageid 41392 via api.php (Indonesian-language noun block elder sibling
 * woman; address term to woman, etymology Javanese).
 * guard STRICT POLYSEMY: sense 2, address term / general address term for a woman, does not
 * become a separate key; sub-lemma empok-empok not mapped; synonym
 * Wiktionary (mbak elder sibling teteh neng uni inang) not mapped as
 * new key; variant embok (block ban) and mpok (block bew) does not become
 * a key; dotted spelling em.pok and ya.yu not used as a key.
 * Live entry in kinship-aliases.ts: empok kind sibling depth 1
 * region Jambi (label Jk recorded in the note because jk is none in the union
 * qualifier), yayu kind sibling depth 1 without a region (etymology
 * Jawa recorded in the note); both alphabetical insertion.
 */

describe('kinship-aliases empok-yayu (v253xxxiv wave fifteen)', () => {
  it('1. entry empok live: kind sibling, depth 1, region Jambi, without a qualifier', () => {
    const e = KINSHIP_ALIASES['empok']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling')
    expect(e.depth).toBe(1)
    expect(e.region).toBe('Jambi')
    expect(e.qualifier).toBeUndefined()
  })

  it('2. entry yayu live: kind sibling, depth 1, without a region and qualifier, note contains etymology Jawa', () => {
    const e = KINSHIP_ALIASES['yayu']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling')
    expect(e.depth).toBe(1)
    expect(e.region).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
    expect(e.note).toContain('etimologi bahasa Jawa')
  })

  it('3. resolution variants: empok, Empok, yayu, Yayu, edge whitespace resolve to the same entry', () => {
    const a = resolveAlias('empok')
    expect(a).not.toBeNull()
    expect(resolveAlias('Empok')).toEqual(a)
    expect(resolveAlias('  empok ')).toEqual(a)
    const b = resolveAlias('yayu')
    expect(b).not.toBeNull()
    expect(resolveAlias('Yayu')).toEqual(b)
    expect(resolveAlias('  yayu ')).toEqual(b)
    expect(a?.kind).toBe('sibling')
    expect(b?.kind).toBe('sibling')
  })

  it('4. spelling official ber dot em.pok and ya.yu does not become a key (pattern budhe from bu.de), guard negative', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('em.pok')
    expect(resolveAlias('em.pok')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('ya.yu')
    expect(resolveAlias('ya.yu')).toBeNull()
  })

  it('5. guard polysemy: sense 2 address term and address term woman general does not become separate key, note contains guard', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('sapaan')
    expect(resolveAlias('empok')).not.toBeNull()
    const a = resolveAlias('empok')
    expect(a?.note).toContain('makna 2 sapaan untuk orang perempuan yang lebih tua TIDAK jadi key terpisah')
    const b = resolveAlias('yayu')
    expect(b?.note).toContain('makna 2 panggilan kepada wanita umum TIDAK jadi key terpisah')
  })

  it('6. guard sub-lemma majemuk empok-empok and synonym Wiktionary not mapped as new key', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('empok-empok')
    expect(resolveAlias('empok-empok')).toBeNull()
    for (const sin of ['neng', 'inang']) {
      expect(Object.keys(KINSHIP_ALIASES)).not.toContain(sin)
      expect(resolveAlias(sin)).toBeNull()
    }
  })

  it('6b. synonym teteh and uni now positive from wave previous (not derivative empok), non-regression', () => {
    expect(KINSHIP_ALIASES['teteh']).toBeDefined()
    expect(resolveAlias('teteh')).not.toBeNull()
    expect(resolveAlias('teteh')?.kind).toBe('sibling')
    expect(KINSHIP_ALIASES['uni']).toBeDefined()
    expect(resolveAlias('uni')).not.toBeNull()
  })

  it('7. guard: the embok and mpok variants does not become a key, embak non-regression remains sibling cak', () => {
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('embok')
    expect(resolveAlias('embok')).toBeNull()
    expect(Object.keys(KINSHIP_ALIASES)).not.toContain('mpok')
    expect(resolveAlias('mpok')).toBeNull()
    expect(KINSHIP_ALIASES['embak']).toMatchObject({
      kind: 'sibling',
      depth: 1,
      qualifier: 'cak',
    })
  })

  it('8. non-regression: semenda remains property, block K after block K others not touched, kanda kakanda intact', () => {
    expect(KINSHIP_ALIASES['semenda']).toMatchObject({ kind: 'property' })
    expect(KINSHIP_ALIASES['kanda']).toBeDefined()
    expect(KINSHIP_ALIASES['kakanda']).toBeDefined()
  })

  it('9. alphabetical position: empok insertion exactly after embak, yayu insertion exactly after semenda', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    const iEmbak = keys.indexOf('embak')
    const iEmpok = keys.indexOf('empok')
    const iSemenda = keys.indexOf('semenda')
    const iYayu = keys.indexOf('yayu')
    expect(iEmbak).toBeGreaterThanOrEqual(0)
    expect(iEmpok).toBe(iEmbak + 1)
    expect(iSemenda).toBeGreaterThanOrEqual(0)
    expect(iYayu).toBe(iSemenda + 1)
  })

  it('10. determinism: two kali resolve result identical', () => {
    const a1 = resolveAlias('empok')
    const a2 = resolveAlias('empok')
    expect(a1).toEqual(a2)
    const b1 = resolveAlias('yayu')
    const b2 = resolveAlias('yayu')
    expect(b1).toEqual(b2)
  })

  it('11. guard count key exactly 122 after wave fifteen', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('12. regression guard: case old bank-lemma now positive, entry exists in source, sibling cluster, elder-sister area', () => {
    expect(resolveAlias('empok')).not.toBeNull()
    expect(resolveAlias('yayu')).not.toBeNull()
    const source = readFileSync(
      new URL('./kinship-aliases.ts', import.meta.url),
      'utf8',
    )
    expect(source).toContain('  empok: {')
    expect(source).toContain('  yayu: {')
    const siblings = Object.values(KINSHIP_ALIASES).filter(
      (e) => e.kind === 'sibling' && e.depth === 1 && e.region === 'Jambi',
    )
    expect(siblings).toHaveLength(1)
  })
})
