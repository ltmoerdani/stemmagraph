import {
  describe,
  expect,
  it,
} from 'vitest'
import {
  NO_EVENT_ENUM,
  isNoAssertionEvent,
  parseNoDatePeriod,
  parseNoLines,
} from './no-assertion'

describe('NO_EVENT_ENUM', () => {
  it('exactly 31 enumset-EVEN values', () => {
    expect(NO_EVENT_ENUM.size).toBe(31)
  })

  it('mencakup contoh inti MARR BIRT DEAT BURI', () => {
    for (const tag of ['MARR', 'BIRT', 'DEAT', 'BURI']) {
      expect(NO_EVENT_ENUM.has(tag)).toBe(true)
    }
  })
})

describe('isNoAssertionEvent', () => {
  it('an EVEN enum is accepted', () => {
    expect(isNoAssertionEvent('MARR')).toBe(true)
  })

  it('an underscore extTag is accepted', () => {
    expect(isNoAssertionEvent('_MYEVENT')).toBe(true)
  })

  it('random payload is rejected', () => {
    expect(isNoAssertionEvent('NOTE')).toBe(false)
    expect(isNoAssertionEvent('marr')).toBe(false)
  })
})

describe('parseNoDatePeriod', () => {
  it('TO form', () => {
    expect(parseNoDatePeriod('TO 1900')).toEqual({
      kind: 'TO',
      to: '1900',
    })
  })

  it('FROM-TO form', () => {
    expect(parseNoDatePeriod('FROM 1900 TO 1950')).toEqual({
      kind: 'FROM-TO',
      from: '1900',
      to: '1950',
    })
  })

  it('a non-DatePeriod pattern returns null', () => {
    expect(parseNoDatePeriod('ABT 1900')).toBeNull()
    expect(parseNoDatePeriod('')).toBeNull()
  })
})

describe('parseNoLines', () => {
  it('NO MARR with DATE TO', () => {
    const result = parseNoLines([
      '1 NO MARR',
      '2 DATE TO 1900',
    ])
    expect(result.warnings).toEqual([])
    expect(result.assertions).toHaveLength(1)
    expect(result.assertions[0].event).toBe('MARR')
    expect(result.assertions[0].date).toBe('TO 1900')
  })

  it('NO BURI with DATE TO 1900', () => {
    const result = parseNoLines(['1 NO BURI', '2 DATE TO 1900'])
    expect(result.assertions[0].date).toBe('TO 1900')
  })

  it('NO multi-event in one input', () => {
    const result = parseNoLines([
      '1 NO MARR',
      '1 NO DIV',
    ])
    expect(result.warnings).toEqual([])
    expect(result.assertions).toHaveLength(2)
    expect(result.assertions[0].event).toBe('MARR')
    expect(result.assertions[1].event).toBe('DIV')
  })

  it('a custom extTag payload is accepted without a warning', () => {
    const result = parseNoLines(['1 NO _MYEVENT'])
    expect(result.warnings).toEqual([])
    expect(result.assertions[0].event).toBe('_MYEVENT')
  })

  it('an invalid payload produces a warning, not a throw', () => {
    const result = parseNoLines(['1 NO BLAG'])
    expect(result.assertions).toHaveLength(0)
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0].line).toBe(1)
  })

  it('FROM-TO round trip, full pattern', () => {
    const result = parseNoLines([
      '1 NO MARR',
      '2 DATE FROM 1900 TO 1950',
      '2 SNOTE tidak pernah menikah',
    ])
    expect(result.assertions[0].date).toBe('FROM 1900 TO 1950')
    expect(result.assertions[0].note).toBe('tidak pernah menikah')
    expect(result.warnings).toEqual([])
  })

  it('a non-NO line closes the open assertion (sub-lines no longer attach), a valid assertion is still stored', () => {
    const result = parseNoLines([
      '1 NO MARR',
      '1 SEX M',
      '1 NO DIV',
      '2 DATE TO 1900',
    ])
    expect(result.assertions).toHaveLength(2)
    expect(result.assertions[0].event).toBe('MARR')
    expect(result.assertions[0].date).toBeUndefined()
    expect(result.assertions[1].event).toBe('DIV')
    expect(result.assertions[1].date).toBe('TO 1900')
  })

  it('PHRASE is attached to the open assertion', () => {
    const result = parseNoLines([
      '1 NO DEAT',
      '2 DATE TO 1950',
      '3 PHRASE sebelum pindah',
    ])
    expect(result.assertions[0].phrase).toBe('sebelum pindah')
  })
})