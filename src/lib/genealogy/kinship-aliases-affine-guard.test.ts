import { describe, expect, it } from 'vitest'
import { aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test polysemy and hyphen (v174-iv, test-only).
 * Source: notes/416 and notes/417 (KBBI VI plus third edition).
 * does not add a new entry to KINSHIP_ALIASES.
 */
describe('kinship-aliases affine guard (v174-iv)', () => {
  it('1. polysemy: father null (column Contains mertua must not bocor becomes alias)', () => {
    expect(resolveAlias('ayah')).toBeNull()
  })

  it('2. polysemy: mother null', () => {
    expect(resolveAlias('ibu')).toBeNull()
  })

  it('3. mertua live since v253-vi: kind property', () => {
    const r = resolveAlias('mertua')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('property')
  })

  it('4. polysemy: ambil base word null', () => {
    expect(resolveAlias('ambil')).toBeNull()
  })

  it('5. polysemy: minantu null', () => {
    expect(resolveAlias('minantu')).toBeNull()
  })

  it('6. besan live since v253-vi kind property, besan2 homonym masakan remains null', () => {
    expect(resolveAlias('besan')?.kind).toBe('property')
    expect(resolveAlias('besan2')).toBeNull()
  })

  it('7. hyphen: nenek-moyang null (The key table uses a space, resolver does not split hyphen)', () => {
    expect(resolveAlias('nenek-moyang')).toBeNull()
  })

  it('8. identity: nenek moyang remains ancestor', () => {
    const r = resolveAlias('nenek moyang')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('ancestor')
  })

  it('9. hyphen explicit: dansa-dansi resolve sibling (key indeed ber-hyphen)', () => {
    const r = resolveAlias('dansa-dansi')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling')
  })

  it('10. homonym: aliasKinds does not contain key berhuruf capitalization', () => {
    for (const key of aliasKinds()) {
      expect(key).toBe(key.toLowerCase())
    }
  })

  it('11. homonym: AKI capitalization resolve equal to aki lowercase, without key aki1 aki2', () => {
    const upper = resolveAlias('AKI')
    const lower = resolveAlias('aki')
    expect(upper).toEqual(lower)
    expect(upper?.kind).toBe('grandparent')
    expect(aliasKinds()).not.toContain('aki1')
    expect(aliasKinds()).not.toContain('aki2')
  })

  it('12. identity: keponakan remains sibling-child', () => {
    const r = resolveAlias('keponakan')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('sibling-child')
  })

  it('13. determinism: resolveAlias two kali result identical on 5 phrase', () => {
    const phrases = ['dansanak', 'dansa-dansi', 'nenek moyang', 'aki', 'keponakan']
    for (const p of phrases) {
      expect(resolveAlias(p)).toEqual(resolveAlias(p))
    }
  })

  it('14. determinism: aliasKinds sorted and deterministic', () => {
    expect(aliasKinds()).toEqual(aliasKinds())
    const sorted = [...aliasKinds()].sort()
    expect(aliasKinds()).toEqual(sorted)
  })
})
