import { describe, expect, it } from 'vitest'
import {
  resolveAgeCompositePhrase,
  resolveSiblingAgeAxis,
} from './kinship-age-axis'

describe('resolveAgeCompositePhrase: six official sub-entries of the adik page', () => {
  it('adik bungsu: official, younger', () => {
    expect(resolveAgeCompositePhrase('adik bungsu')).toEqual({
      base: 'adik',
      axis: 'younger',
      dictionaryRecorded: true,
    })
  })

  it('adik ipar: official, younger', () => {
    expect(resolveAgeCompositePhrase('adik ipar')).toEqual({
      base: 'adik',
      axis: 'younger',
      dictionaryRecorded: true,
    })
  })

  it('adik seayah: official, younger', () => {
    expect(resolveAgeCompositePhrase('adik seayah')).toEqual({
      base: 'adik',
      axis: 'younger',
      dictionaryRecorded: true,
    })
  })

  it('adik seibu: official, younger', () => {
    expect(resolveAgeCompositePhrase('adik seibu')).toEqual({
      base: 'adik',
      axis: 'younger',
      dictionaryRecorded: true,
    })
  })

  it('adik seibu seayah: official, younger', () => {
    expect(resolveAgeCompositePhrase('adik seibu seayah')).toEqual({
      base: 'adik',
      axis: 'younger',
      dictionaryRecorded: true,
    })
  })

  it('adik sepupu: official, younger', () => {
    expect(resolveAgeCompositePhrase('adik sepupu')).toEqual({
      base: 'adik',
      axis: 'younger',
      dictionaryRecorded: true,
    })
  })
})

describe('resolveAgeCompositePhrase: kakak ipar and unrecognized phrases', () => {
  it('kakak ipar: productive composition, dictionaryRecorded false (notes 404)', () => {
    expect(resolveAgeCompositePhrase('kakak ipar')).toEqual({
      base: 'kakak',
      axis: 'older',
      dictionaryRecorded: false,
    })
  })

  it('a phrase without an age qualifier returns null', () => {
    expect(resolveAgeCompositePhrase('adik')).toBeNull()
    expect(resolveAgeCompositePhrase('kakak')).toBeNull()
  })

  it('input normalization: trim, lowercase, collapse spaces', () => {
    expect(resolveAgeCompositePhrase('  ADIK   Seibu  ')).toEqual({
      base: 'adik',
      axis: 'younger',
      dictionaryRecorded: true,
    })
  })
})

describe('resolveSiblingAgeAxis', () => {
  it('A born earlier: older', () => {
    expect(resolveSiblingAgeAxis('1990-01-01', '1995-06-15')).toBe('older')
  })

  it('A born later: younger', () => {
    expect(resolveSiblingAgeAxis('2000-03-10', '1995-06-15')).toBe('younger')
  })

  it('one date missing: unknown', () => {
    expect(resolveSiblingAgeAxis(null, '1995-06-15')).toBe('unknown')
    expect(resolveSiblingAgeAxis('1990-01-01', undefined)).toBe('unknown')
  })

  it('identical dates: unknown', () => {
    expect(resolveSiblingAgeAxis('1995-06-15', '1995-06-15')).toBe('unknown')
  })

  it('invalid date: unknown without throwing', () => {
    expect(resolveSiblingAgeAxis('bukan-tanggal', '1995-06-15')).toBe('unknown')
    expect(resolveSiblingAgeAxis(new Date('tidak valid'), '1995-06-15')).toBe(
      'unknown',
    )
  })

  it('Date object input is supported', () => {
    expect(
      resolveSiblingAgeAxis(new Date('1990-01-01'), new Date('1995-06-15')),
    ).toBe('older')
  })
})

describe('axis and phrase integration', () => {
  it('the kakak ipar phrase is consistent with the axis from birth dates', () => {
    const res = resolveAgeCompositePhrase('kakak ipar')
    expect(res).not.toBeNull()
    const axis = resolveSiblingAgeAxis('1985-02-03', '1990-07-07')
    expect(res?.axis).toBe(axis)
  })

  it('the adik bungsu phrase is consistent with the younger axis', () => {
    const res = resolveAgeCompositePhrase('adik bungsu')
    expect(res).not.toBeNull()
    const axis = resolveSiblingAgeAxis('2001-12-31', '1998-04-01')
    expect(axis).toBe('younger')
    expect(res?.axis).toBe(axis)
  })
})
