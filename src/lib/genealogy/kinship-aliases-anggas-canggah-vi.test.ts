import { describe, expect, it } from 'vitest'
import { KINSHIP_ALIASES, resolveAlias } from './kinship-aliases'

// Evidence v240-i: three page official KBBI VI opened 4 Oct 2026 (report Sena session 227).
// anggas1 sixth generation or fifth descendant; homonym anggas2 karang buatan (Mdr)
// and anggas3 tali perut (Jw) not used. canggah2 = piut, cucu from cucu.
// piut one sense without sub-entry miut.
describe('kinship-aliases anggas and canggah basis KBBI VI (v240-i)', () => {
  it('anggas positive: kind descendant depth 5', () => {
    const r = resolveAlias('anggas')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('descendant')
    expect(r?.depth).toBe(5)
  })

  it('anggas: normalization capitalization and space', () => {
    expect(resolveAlias('Anggas')?.depth).toBe(5)
    expect(resolveAlias('ANGGAS')?.kind).toBe('descendant')
    expect(resolveAlias('  anggas  ')?.depth).toBe(5)
  })

  it('note anggas contains anchor KBBI VI and marker homonym karang and tali perut', () => {
    const note = KINSHIP_ALIASES['anggas'].note ?? ''
    expect(note).toContain('KBBI VI')
    expect(note).toContain('generasi keenam')
    expect(note).toContain('keturunan kelima')
    expect(note).toContain('karang')
    expect(note).toContain('tali perut')
  })

  it('canggah remains kind descendant depth 4', () => {
    const r = resolveAlias('canggah')
    expect(r?.kind).toBe('descendant')
    expect(r?.depth).toBe(4)
  })

  it('note canggah contains piut and cucu from cucu, note old hilang', () => {
    const note = KINSHIP_ALIASES['canggah'].note ?? ''
    expect(note).toContain('KBBI VI')
    expect(note).toContain('piut')
    expect(note).toContain('cucu dari cucu')
    expect(note).not.toContain('padanan tidak langsung')
  })

  it('piut remains kind descendant depth 4', () => {
    expect(resolveAlias('piut')).toEqual({ kind: 'descendant', depth: 4 })
  })

  it('cicit remains kind descendant depth 3, note gel27 pengayaan not merusak structure', () => {
    const r = resolveAlias('cicit')
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('descendant')
    expect(r?.depth).toBe(3)
    expect(r?.note).toContain('anak dari cucu')
  })

  it('order kedalaman descendant: cicit 3, piut and canggah 4, anggas 5', () => {
    const depths = ['cicit', 'piut', 'canggah', 'anggas'].map(
      (k) => KINSHIP_ALIASES[k].depth,
    )
    expect(depths).toEqual([3, 4, 4, 5])
  })

  it('regression: kakek, nenek, aki, datuk, eyang unchanged', () => {
    expect(KINSHIP_ALIASES['kakek']).toEqual({ kind: 'grandparent' })
    expect(KINSHIP_ALIASES['nenek']).toEqual({ kind: 'grandparent' })
    expect(KINSHIP_ALIASES['aki']).toEqual({ kind: 'grandparent', region: 'Sunda' })
    expect(KINSHIP_ALIASES['datuk']).toMatchObject({
      kind: 'grandparent',
      region: 'Melayu',
    })
    expect(KINSHIP_ALIASES['eyang']).toEqual({
      kind: 'grandparent',
      qualifier: 'jw',
      region: 'Jawa',
      register: 'hormat',
    })
  })

  it.each(['miut', 'ranggas', 'anggasan', 'anggas2', 'anggas3'])(
    'lemma tak dikenal %j tidak membentuk alias',
    (phrase) => {
      expect(resolveAlias(phrase)).toBeNull()
      expect(KINSHIP_ALIASES[phrase]).toBeUndefined()
    },
  )

  it.each(['anggas', 'canggah', 'piut'])(
    'struktur record %s konsisten: kind string, depth angka, note bila ada berupa string',
    (key) => {
      const e = KINSHIP_ALIASES[key]
      expect(typeof e.kind).toBe('string')
      expect(typeof e.depth).toBe('number')
      if (e.note !== undefined) {
        expect(typeof e.note).toBe('string')
        expect(e.note.length).toBeGreaterThan(0)
      }
    },
  )

  it('anggas and canggah does not contain qualifier, region, or register', () => {
    for (const key of ['anggas', 'canggah']) {
      const e = KINSHIP_ALIASES[key]
      expect(e.qualifier).toBeUndefined()
      expect(e.region).toBeUndefined()
      expect(e.register).toBeUndefined()
    }
  })
})
