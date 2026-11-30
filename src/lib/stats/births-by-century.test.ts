import { describe, expect, it } from 'vitest'
import {
  computeBirthsByCentury,
  type BirthRecord,
} from './births-by-century'

function rec(personId: string, birthDate: string | null): BirthRecord {
  return { personId, birthDate }
}

describe('computeBirthsByCentury', () => {
  it('empty input yields zeroed output without throw', () => {
    const result = computeBirthsByCentury([])
    expect(result.centuries).toEqual([])
    expect(result.total).toBe(0)
    expect(result.undated).toBe(0)
  })

  it('basic case for a single century', () => {
    const result = computeBirthsByCentury([
      rec('P1', '1540-05-10'),
      rec('P2', '1566-01-02'),
      rec('P3', '1599-12-31'),
    ])
    expect(result.centuries).toEqual([{ century: '1500', count: 3 }])
    expect(result.total).toBe(3)
    expect(result.undated).toBe(0)
  })

  it('multiple centuries sorted ASC numerically from shuffled input', () => {
    const result = computeBirthsByCentury([
      rec('P1', '1850-06-15'),
      rec('P2', '1720-03-01'),
      rec('P3', '1490-07-20'),
      rec('P4', '1999-11-11'),
      rec('P5', '1744-04-04'),
    ])
    expect(result.centuries).toEqual([
      { century: '1400', count: 1 },
      { century: '1700', count: 2 },
      { century: '1800', count: 1 },
      { century: '1900', count: 1 },
    ])
    expect(result.total).toBe(5)
  })

  it('all birthDate null yields fully undated without centuries', () => {
    const result = computeBirthsByCentury([
      rec('P1', null),
      rec('P2', null),
      rec('P3', null),
    ])
    expect(result.centuries).toEqual([])
    expect(result.total).toBe(0)
    expect(result.undated).toBe(3)
  })

  it('mixed dated and undated', () => {
    const result = computeBirthsByCentury([
      rec('P1', '1820-02-20'),
      rec('P2', null),
      rec('P3', '1899-06-30'),
      rec('P4', null),
      rec('P5', '1801-01-01'),
    ])
    expect(result.centuries).toEqual([
      { century: '1800', count: 3 },
    ])
    expect(result.total).toBe(3)
    expect(result.undated).toBe(2)
  })

  it('boundary 1699 falls in century 1600 and 1700 falls in century 1700', () => {
    const result = computeBirthsByCentury([
      rec('P1', '1699-12-31'),
      rec('P2', '1700-01-01'),
    ])
    expect(result.centuries).toEqual([
      { century: '1600', count: 1 },
      { century: '1700', count: 1 },
    ])
  })

  it('boundary 1999 falls in century 1900 and 2000 falls in century 2000', () => {
    const result = computeBirthsByCentury([
      rec('P1', '1999-12-31'),
      rec('P2', '2000-01-01'),
    ])
    expect(result.centuries).toEqual([
      { century: '1900', count: 1 },
      { century: '2000', count: 1 },
    ])
  })

  it('boundary 1799 falls in century 1700 and 1800 falls in century 1800', () => {
    const result = computeBirthsByCentury([
      rec('P1', '1799-12-31'),
      rec('P2', '1800-01-01'),
    ])
    expect(result.centuries).toEqual([
      { century: '1700', count: 1 },
      { century: '1800', count: 1 },
    ])
  })

  it('duplicate personId not deduped: every entry counted', () => {
    const result = computeBirthsByCentury([
      rec('P1', '1750-05-05'),
      rec('P1', '1760-06-06'),
      rec('P1', '1770-07-07'),
    ])
    expect(result.centuries).toEqual([{ century: '1700', count: 3 }])
    expect(result.total).toBe(3)
  })

  it('total equals the sum of counts across all centuries', () => {
    const result = computeBirthsByCentury([
      rec('P1', '1500-01-01'),
      rec('P2', '1600-02-02'),
      rec('P3', '1601-03-03'),
      rec('P4', '1700-04-04'),
      rec('P5', null),
    ])
    const sum = result.centuries.reduce((acc, row) => acc + row.count, 0)
    expect(result.total).toBe(sum)
    expect(result.total).toBe(4)
  })

  it('empty cohort in the middle never appears as a zero row', () => {
    const result = computeBirthsByCentury([
      rec('P1', '1450-01-01'),
      rec('P2', '1950-01-01'),
    ])
    expect(result.centuries).toEqual([
      { century: '1400', count: 1 },
      { century: '1900', count: 1 },
    ])
  })

  it('determinism: two input orders produce identical output', () => {
    const a = [
      rec('P1', '1620-03-03'),
      rec('P2', '1815-07-04'),
      rec('P3', '1702-11-30'),
      rec('P4', null),
      rec('P5', '1988-02-29'),
    ]
    const b = [...a].reverse()
    expect(computeBirthsByCentury(a)).toEqual(computeBirthsByCentury(b))
  })

  it('throws when records is not an array', () => {
    expect(() => computeBirthsByCentury('bukan array')).toThrow(
      'births-by-century: records must be an array',
    )
  })

  it('throws when an entry is not an object', () => {
    expect(() => computeBirthsByCentury([42])).toThrow(
      'births-by-century: entry must be an object',
    )
    expect(() => computeBirthsByCentury([null])).toThrow(
      'births-by-century: entry must be an object',
    )
  })

  it('throws when personId is not a string', () => {
    expect(() => computeBirthsByCentury([{ personId: 7, birthDate: '1700-01-01' }])).toThrow(
      'births-by-century: personId must be a string',
    )
  })

  it('throws when personId is an empty string', () => {
    expect(() => computeBirthsByCentury([rec('', '1700-01-01')])).toThrow(
      'births-by-century: personId must not be an empty string',
    )
  })

  it('throws when birthDate has a type other than string or null', () => {
    expect(() => computeBirthsByCentury([{ personId: 'P1', birthDate: 17000101 }])).toThrow(
      'births-by-century: birthDate must be a string or null',
    )
    expect(() => computeBirthsByCentury([{ personId: 'P1', birthDate: undefined }])).toThrow(
      'births-by-century: birthDate must be a string or null',
    )
  })

  it('throws when the format is not YYYY-MM-DD', () => {
    expect(() => computeBirthsByCentury([rec('P1', 'abc')])).toThrow(
      'births-by-century: date format must be YYYY-MM-DD',
    )
    expect(() => computeBirthsByCentury([rec('P1', '1700-1-1')])).toThrow(
      'births-by-century: date format must be YYYY-MM-DD',
    )
    expect(() => computeBirthsByCentury([rec('P1', '1700/01/01')])).toThrow(
      'births-by-century: date format must be YYYY-MM-DD',
    )
  })

  it('throws on month 00 or 13 or 31 April', () => {
    expect(() => computeBirthsByCentury([rec('P1', '1700-00-10')])).toThrow(
      'births-by-century: month must be 1 to 12',
    )
    expect(() => computeBirthsByCentury([rec('P1', '1700-13-10')])).toThrow(
      'births-by-century: month must be 1 to 12',
    )
    expect(() => computeBirthsByCentury([rec('P1', '1701-04-31')])).toThrow(
      'births-by-century: date is not a valid calendar date',
    )
  })

  it('29 Feb in a non leap year throws and 29 Feb in a leap year is valid', () => {
    expect(() => computeBirthsByCentury([rec('P1', '1900-02-29')])).toThrow(
      'births-by-century: date is not a valid calendar date',
    )
    const result = computeBirthsByCentury([rec('P1', '2000-02-29')])
    expect(result.centuries).toEqual([{ century: '2000', count: 1 }])
  })

  it('birthDate null never reaches the format parser', () => {
    const result = computeBirthsByCentury([rec('P1', null)])
    expect(result.undated).toBe(1)
    expect(result.total).toBe(0)
  })
})
