import { describe, expect, it } from 'vitest'
import { aliasNoteForPhrase, aliasDisplay } from './kinship-alias-note'

describe('aliasNoteForPhrase (core cases, early commit)', () => {
  it('aki Sundanese becomes a regional term for kakek nenek', () => {
    expect(aliasNoteForPhrase('aki')).toBe('regional term for kakek nenek')
  })

  it('eyang Javanese honorific becomes an honorific term for kakek nenek', () => {
    expect(aliasNoteForPhrase('eyang')).toBe('honorific term (Jawa) for kakek nenek')
  })

  it('an unrecognized phrase returns null', () => {
    expect(aliasNoteForPhrase('bukan alias')).toBeNull()
  })
})

describe('aliasNoteForPhrase (phase ii, full AC v176-ii)', () => {
  it('ninik Malay/Minangkabau honorific carries the region in the note', () => {
    expect(aliasNoteForPhrase('ninik')).toBe(
      'honorific term (Melayu/Minangkabau) for kakek nenek'
    )
  })

  it('nini multi-region without honorific register becomes a regional term', () => {
    expect(aliasNoteForPhrase('nini')).toBe('regional term for kakek nenek')
  })

  it('mbah Javanese without honorific register becomes a regional term', () => {
    expect(aliasNoteForPhrase('mbah')).toBe('regional term for kakek nenek')
  })

  it('opa Betawi cak becomes a regional term without region in the text', () => {
    expect(aliasNoteForPhrase('opa')).toBe('regional term for kakek nenek')
  })

  it('misan Sundanese maps to the standard label sepupu', () => {
    expect(aliasNoteForPhrase('misan')).toBe('regional term for sepupu')
  })

  it('a collective entry without regional metadata returns null', () => {
    expect(aliasNoteForPhrase('karuhun')).toBeNull()
    expect(aliasNoteForPhrase('nenek moyang')).toBeNull()
  })

  it('the national standard label returns null', () => {
    expect(aliasNoteForPhrase('anak')).toBeNull()
    expect(aliasNoteForPhrase('sepupu')).toBeNull()
  })

  it('space and capital normalization is still recognized', () => {
    expect(aliasNoteForPhrase('  Eyang  ')).toBe('honorific term (Jawa) for kakek nenek')
  })
})

describe('aliasDisplay (phase ii)', () => {
  it('regional alias: main standard label plus note and metadata', () => {
    expect(aliasDisplay('eyang')).toEqual({
      label: 'kakek nenek',
      note: 'honorific term (Jawa) for kakek nenek',
      region: 'Jawa',
      register: 'hormat',
    })
  })

  it('standard label: main label, null note, null metadata', () => {
    expect(aliasDisplay('anak')).toEqual({
      label: 'anak',
      note: null,
      region: null,
      register: null,
    })
  })

  it('an unrecognized phrase returns null', () => {
    expect(aliasDisplay('bukan alias')).toBeNull()
  })

  it('a non-regional homograph note still shows via entry.note', () => {
    expect(aliasDisplay('datuk')).toEqual({
      label: 'kakek nenek',
      note: 'homonim: makna 2 leluhur saat konteks naik jauh',
      region: 'Melayu',
      register: null,
    })
  })
})

describe('aliasDisplay locale en (phase ii)', () => {
  it('eyang in locale en is labeled grandparent', () => {
    const disp = aliasDisplay('eyang', 'en')
    expect(disp?.label).toBe('grandparent')
    expect(disp?.region).toBe('Jawa')
  })

  it('anak in locale en is labeled child', () => {
    expect(aliasDisplay('anak', 'en')?.label).toBe('child')
  })
})

describe('determinism (phase ii)', () => {
  it('repeated calls produce identical output', () => {
    expect(aliasDisplay('aki')).toEqual(aliasDisplay('aki'))
    expect(aliasNoteForPhrase('eyang')).toBe(aliasNoteForPhrase('eyang'))
    expect(JSON.stringify(aliasDisplay('nini'))).toBe(JSON.stringify(aliasDisplay('nini')))
  })
})
