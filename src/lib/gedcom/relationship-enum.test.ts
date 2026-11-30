// relationship-enum unit test (v159 phase ii): resolution of the GEDCOM 7
// string level, case-sensitive without normalization, an unknown value
// yields an intact raw phrase, and a phrase starting with an underscore is not
// processed specially, raw is always intact, and results are deterministic.

import { describe, expect, it } from 'vitest'
import {
  ADOP_VALUES,
  FAMC_STAT_VALUES,
  PEDI_VALUES,
  resolveAdop,
  resolveFamcStat,
  resolvePedi,
} from './relationship-enum'

describe('resolveFamcStat - enum valid', () => {
  it.each(FAMC_STAT_VALUES)('recognizes the valid value %s', (v) => {
    const res = resolveFamcStat(v)
    expect(res.known).toBe(true)
    expect(res.value).toBe(v)
    expect(res.phrase).toBeNull()
    expect(res.raw).toBe(v)
  })
})

describe('resolvePedi - enum valid', () => {
  it.each(PEDI_VALUES)('recognizes the valid value %s', (v) => {
    const res = resolvePedi(v)
    expect(res.known).toBe(true)
    expect(res.value).toBe(v)
    expect(res.phrase).toBeNull()
    expect(res.raw).toBe(v)
  })
})

describe('resolveAdop - enum valid', () => {
  it.each(ADOP_VALUES)('recognizes the valid value %s', (v) => {
    const res = resolveAdop(v)
    expect(res.known).toBe(true)
    expect(res.value).toBe(v)
    expect(res.phrase).toBeNull()
    expect(res.raw).toBe(v)
  })
})

describe('unknown values', () => {
  it('FOO outside the enum: known false, value null, phrase intact', () => {
    const res = resolveFamcStat('FOO')
    expect(res.known).toBe(false)
    expect(res.value).toBeNull()
    expect(res.phrase).toBe('FOO')
    expect(res.raw).toBe('FOO')
  })

  it('FOO behaves the same on PEDI and ADOP', () => {
    for (const res of [resolvePedi('FOO'), resolveAdop('FOO')]) {
      expect(res.known).toBe(false)
      expect(res.value).toBeNull()
      expect(res.phrase).toBe('FOO')
      expect(res.raw).toBe('FOO')
    }
  })

  it('a phrase prefixed with an underscore is not processed specially: _kira-kira', () => {
    const res = resolveFamcStat('_kira-kira')
    expect(res.known).toBe(false)
    expect(res.value).toBeNull()
    expect(res.phrase).toBe('_kira-kira')
    expect(res.raw).toBe('_kira-kira')
  })

  it('a phrase prefixed with an underscore is not processed specially: _dianggap', () => {
    const res = resolvePedi('_dianggap')
    expect(res.known).toBe(false)
    expect(res.value).toBeNull()
    expect(res.phrase).toBe('_dianggap')
    expect(res.raw).toBe('_dianggap')
  })
})

describe('case-sensitivity and raw shape', () => {
  it('lowercase proven is not equal to PROVEN: known false', () => {
    const res = resolveFamcStat('proven')
    expect(res.known).toBe(false)
    expect(res.value).toBeNull()
    expect(res.phrase).toBe('proven')
    expect(res.raw).toBe('proven')
  })

  it('lowercase birth is not accepted on PEDI', () => {
    const res = resolvePedi('birth')
    expect(res.known).toBe(false)
    expect(res.value).toBeNull()
    expect(res.phrase).toBe('birth')
  })

  it('empty string: known false, phrase and raw empty', () => {
    const res = resolveFamcStat('')
    expect(res.known).toBe(false)
    expect(res.value).toBeNull()
    expect(res.phrase).toBe('')
    expect(res.raw).toBe('')
  })

  it('edge whitespace is kept as-is in raw without trimming', () => {
    const res = resolveFamcStat('  PROVEN  ')
    expect(res.known).toBe(false)
    expect(res.value).toBeNull()
    expect(res.phrase).toBe('  PROVEN  ')
    expect(res.raw).toBe('  PROVEN  ')
  })

  it('a valid value is unchanged: raw is exactly equal to the input', () => {
    const res = resolveAdop('BOTH')
    expect(res.raw).toBe('BOTH')
    expect(res.value).toBe('BOTH')
  })
})

describe('determinism', () => {
  it('two calls yield an identical object (toEqual)', () => {
    for (const resolve of [resolveFamcStat, resolvePedi, resolveAdop]) {
      expect(resolve('FOO')).toEqual(resolve('FOO'))
      expect(resolve('PROVEN')).toEqual(resolve('PROVEN'))
      expect(resolve('  PROVEN ')).toEqual(resolve('  PROVEN '))
    }
  })
})
