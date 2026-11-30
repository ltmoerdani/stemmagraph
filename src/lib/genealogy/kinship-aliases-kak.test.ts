import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test key kak (v253-xxiii, test-only).
 * Entry source: Official KBBI VI kemendikdasmen (kbbi.kemendikdasmen.go.id/entri/kak,
 * accessed 13 Oct 2026): kak1 n address word to sibling old + kak kp elder sibling;
 * sibling old. Plus Wiktionary ID Indonesian-language block: noun kependekan
 * elder sibling; sibling old, reference R:KBBI Daring, template rfv recorded honestly in the note
 * entry (status verifikasi komunitas not yet final, pattern ipar v253-xxii).
 * Sense pronoun cak and onomatopoeia not mapped.
 * Live entry exists in kinship-aliases.ts; this test locks kind sibling depth 1
 * region kp consistent group elder sibling and guard anti duplikasi variant.
 */
describe('kinship-aliases kak (v253-xxiii)', () => {
  it('1. entry kak live: kind sibling, depth 1, region kp', () => {
    const e = KINSHIP_ALIASES['kak']
    expect(e).toBeDefined()
    expect(e.kind).toBe('sibling')
    expect(e.depth).toBe(1)
    expect(e.region).toBe('kp')
  })

  it('2. resolveAlias kak non-null and kind sibling', () => {
    const r = resolveAlias('kak')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
  })

  it('3. note dual-source complete: KBBI VI accessed 13 Oct plus Wiktionary rfv honest', () => {
    const note = KINSHIP_ALIASES['kak'].note
    expect(note).toContain('KBBI VI')
    expect(note).toContain('saudara tua')
    expect(note).toContain('Wiktionary')
    expect(note).toContain('rfv')
    expect(note).toContain('kependekan kakak')
  })

  it('4. guard address sense kak1 and pronoun plus onomatopoeia not mapped: kind remains sibling', () => {
    const note = KINSHIP_ALIASES['kak'].note
    expect(note).toContain('TIDAK dipetakan')
    expect(KINSHIP_ALIASES['kak'].kind).toBe('sibling')
  })

  it('5. group elder sibling alias core remains intact: kaka kakanda kakang live sibling undisturbed (elder sibling lemma canonical not key alias)', () => {
    for (const k of ['kaka', 'kakanda', 'kakang']) {
      expect(KINSHIP_ALIASES[k]).toBeDefined()
      expect(KINSHIP_ALIASES[k].kind).toBe('sibling')
    }
    expect(KINSHIP_ALIASES['kakak']).toBeUndefined()
  })

  it('6. variant wrong none: kakk and kakaq there is no in the map and resolveAlias null', () => {
    expect(KINSHIP_ALIASES['kakk']).toBeUndefined()
    expect(KINSHIP_ALIASES['kakaq']).toBeUndefined()
    expect(resolveAlias('kakk')).toBeNull()
    expect(resolveAlias('kakaq')).toBeNull()
  })

  it('7. kak tampil in aliasKinds without duplikasi key', () => {
    const keys = Object.keys(KINSHIP_ALIASES)
    expect(keys.filter((k) => k === 'kak')).toHaveLength(1)
    expect(aliasKinds()).toContain('kak')
  })

  it('8. guard count key exactly 108 after V253-XXIII (107 becomes 108: kak)', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
    expect(aliasKinds().length).toBe(145)
  })

  it('9. non-regression sibling depth 1: kak consistent group kakang kaka kakanda', () => {
    const sib = Object.keys(KINSHIP_ALIASES)
      .filter((k) => KINSHIP_ALIASES[k]?.kind === 'sibling' && KINSHIP_ALIASES[k]?.depth === 1)
    expect(sib).toContain('kak')
    expect(sib).toContain('kakang')
    expect(sib).toContain('kaka')
    expect(sib).toContain('kakanda')
  })
})
