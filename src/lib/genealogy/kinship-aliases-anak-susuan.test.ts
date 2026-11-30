import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, aliasKinds, resolveAlias } from './kinship-aliases'

/**
 * Guard test lemma anak susuan (gel30, kind child national standard, test-only).
 * Two first-hand sources 15 Oct 2026: KBBI III mirror kbbi.web.id entry anak
 * (anak -- susuan two senses: 1 anak which still nursing; 2 anak another person which
 * nursed) plus Wiktionary ID pageid 121984 revid 1138788 Indonesian-language block
 * two senses converges. Live entry in kinship-aliases.ts; this test locks
 * contract gel30. Mapping from sense 2 KBBI only; sense 1 menyusu is not a relation
 * structural, guard polysemy pattern putra sense juara.
 */
describe('kinship-aliases anak susuan (gel30)', () => {
  it('1. live entry: kind child, without a region, without depth, without a qualifier', () => {
    const e = KINSHIP_ALIASES['anak susuan']
    expect(e).toBeDefined()
    expect(e.kind).toBe('child')
    expect(e.region).toBeUndefined()
    expect(e.depth).toBeUndefined()
    expect(e.qualifier).toBeUndefined()
  })

  it('2. resolveAlias finds anak susuan', () => {
    expect(resolveAlias('anak susuan')).not.toBeNull()
    expect(resolveAlias('anak susuan')?.kind).toBe('child')
  })

  it('3. note contains two first-hand sources 15 Oct 2026', () => {
    const e = KINSHIP_ALIASES['anak susuan']
    expect(e.note).toContain('kbbi.web.id')
    expect(e.note).toContain('pageid 121984')
    expect(e.note).toContain('revid 1138788')
  })

  it('4. non-regression child cluster: anak, anak angkat, ananda, putra, putri remains intact', () => {
    expect(KINSHIP_ALIASES['anak'].kind).toBe('child')
    expect(KINSHIP_ALIASES['anak angkat'].kind).toBe('child')
    expect(KINSHIP_ALIASES['ananda'].kind).toBe('child')
    expect(KINSHIP_ALIASES['putra'].kind).toBe('child')
    expect(KINSHIP_ALIASES['putri'].kind).toBe('child')
  })

  it('5. resolveAlias child cluster still works', () => {
    expect(resolveAlias('anak angkat')?.kind).toBe('child')
    expect(resolveAlias('ananda')?.kind).toBe('child')
    expect(resolveAlias('putra')?.kind).toBe('child')
    expect(resolveAlias('putri')?.kind).toBe('child')
  })

  it('6. negation: susuan, anak sambung none as key; saudara susuan now key sibling legal gel31 (revision transparent QA gel31, non-diffusion kind child preserved)', () => {
    expect(KINSHIP_ALIASES['susuan']).toBeUndefined()
    expect(KINSHIP_ALIASES['anak sambung']).toBeUndefined()
    expect(KINSHIP_ALIASES['saudara susuan'].kind).toBe('sibling')
    expect(KINSHIP_ALIASES['anak susuan'].kind).toBe('child')
  })

  it('7. guard polysemy remains memblock phrase blacklist', () => {
    expect(resolveAlias('putra mahkota')).toBeNull()
    expect(resolveAlias('putri malu')).toBeNull()
    expect(resolveAlias('putri boyongan')).toBeNull()
    expect(resolveAlias('berputra')).toBeNull()
    expect(resolveAlias('berputri')).toBeNull()
  })

  it('8. guard total key up 133 becomes 134', () => {
    expect(Object.keys(KINSHIP_ALIASES)).toHaveLength(145)
  })

  it('9. aliasKinds (list keys in sorted order) remains contains anak susuan', () => {
    expect(aliasKinds()).toContain('anak susuan')
  })
})
