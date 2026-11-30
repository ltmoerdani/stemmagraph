import { describe, expect, it } from 'vitest'
import {
  computeDeathsByCentury,
  type DeathRecord,
} from './deaths-by-century'

function rec(personId: string, deathDate: string | null): DeathRecord {
  return { personId, deathDate }
}

describe('computeDeathsByCentury', () => {
  it('empty input yields zeroed output without throw', () => {
    const result = computeDeathsByCentury([])
    expect(result.centuries).toEqual([])
    expect(result.total).toBe(0)
    expect(result.undated).toBe(0)
  })

  it('basic case for a single century', () => {
    const result = computeDeathsByCentury([
      rec('P1', '1540-05-10'),
      rec('P2', '1566-01-02'),
      rec('P3', '1599-12-31'),
    ])
    expect(result.centuries).toEqual([{ century: '1500', count: 3 }])
    expect(result.total).toBe(3)
    expect(result.undated).toBe(0)
  })

  it('multiple centuries sorted ASC numerically from shuffled input', () => {
    const result = computeDeathsByCentury([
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

  it('all deathDate null yields fully undated without centuries', () => {
    const result = computeDeathsByCentury([
      rec('P1', null),
      rec('P2', null),
      rec('P3', null),
    ])
    expect(result.centuries).toEqual([])
    expect(result.total).toBe(0)
    expect(result.undated).toBe(3)
  })

  it('mixed dated and undated', () => {
    const result = computeDeathsByCentury([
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
    const result = computeDeathsByCentury([
      rec('P1', '1699-12-31'),
      rec('P2', '1700-01-01'),
    ])
    expect(result.centuries).toEqual([
      { century: '1600', count: 1 },
      { century: '1700', count: 1 },
    ])
  })

  it('boundary 1999 falls in century 1900 and 2000 falls in century 2000', () => {
    const result = computeDeathsByCentury([
      rec('P1', '1999-12-31'),
      rec('P2', '2000-01-01'),
    ])
    expect(result.centuries).toEqual([
      { century: '1900', count: 1 },
      { century: '2000', count: 1 },
    ])
  })

  it('duplicate personId not deduped: every entry counted', () => {
    const result = computeDeathsByCentury([
      rec('P1', '1750-05-05'),
      rec('P1', '1760-06-06'),
      rec('P1', '1770-07-07'),
    ])
    expect(result.centuries).toEqual([{ century: '1700', count: 3 }])
    expect(result.total).toBe(3)
  })

  it('total equals the sum of counts across all centuries', () => {
    const result = computeDeathsByCentury([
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
    const result = computeDeathsByCentury([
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
    expect(computeDeathsByCentury(a)).toEqual(computeDeathsByCentury(b))
  })

  it('throws when records is not an array', () => {
    expect(() => computeDeathsByCentury('bukan array')).toThrow(
      'deaths-by-century: records must be an array',
    )
  })

  it('throws when an entry is not an object', () => {
    expect(() => computeDeathsByCentury([42])).toThrow(
      'deaths-by-century: entry must be an object',
    )
    expect(() => computeDeathsByCentury([null])).toThrow(
      'deaths-by-century: entry must be an object',
    )
  })

  it('throws when personId is not a string', () => {
    expect(() => computeDeathsByCentury([{ personId: 7, deathDate: '1700-01-01' }])).toThrow(
      'deaths-by-century: personId must be a string',
    )
  })

  it('throws when personId is an empty string', () => {
    expect(() => computeDeathsByCentury([rec('', '1700-01-01')])).toThrow(
      'deaths-by-century: personId must not be an empty string',
    )
  })

  it('throws when deathDate has a type other than string or null', () => {
    expect(() => computeDeathsByCentury([{ personId: 'P1', deathDate: 17000101 }])).toThrow(
      'deaths-by-century: deathDate must be a string or null',
    )
    expect(() => computeDeathsByCentury([{ personId: 'P1', deathDate: undefined }])).toThrow(
      'deaths-by-century: deathDate must be a string or null',
    )
  })

  it('throws when the format is not YYYY-MM-DD', () => {
    expect(() => computeDeathsByCentury([rec('P1', 'abc')])).toThrow(
      'deaths-by-century: date format must be YYYY-MM-DD',
    )
    expect(() => computeDeathsByCentury([rec('P1', '1700-1-1')])).toThrow(
      'deaths-by-century: date format must be YYYY-MM-DD',
    )
    expect(() => computeDeathsByCentury([rec('P1', '1700/01/01')])).toThrow(
      'deaths-by-century: date format must be YYYY-MM-DD',
    )
  })

  it('throws on month 00 or 13 or 31 April', () => {
    expect(() => computeDeathsByCentury([rec('P1', '1700-00-10')])).toThrow(
      'deaths-by-century: month must be 1 to 12',
    )
    expect(() => computeDeathsByCentury([rec('P1', '1700-13-10')])).toThrow(
      'deaths-by-century: month must be 1 to 12',
    )
    expect(() => computeDeathsByCentury([rec('P1', '1701-04-31')])).toThrow(
      'deaths-by-century: date is not a valid calendar date',
    )
  })

  it('29 Feb in a non leap year throws and 29 Feb in a leap year is valid', () => {
    expect(() => computeDeathsByCentury([rec('P1', '1900-02-29')])).toThrow(
      'deaths-by-century: date is not a valid calendar date',
    )
    const result = computeDeathsByCentury([rec('P1', '2000-02-29')])
    expect(result.centuries).toEqual([{ century: '2000', count: 1 }])
  })

  it('deathDate null never reaches the format parser', () => {
    const result = computeDeathsByCentury([rec('P1', null)])
    expect(result.undated).toBe(1)
    expect(result.total).toBe(0)
  })
})
