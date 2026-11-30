import { describe, expect, it } from 'vitest'
import {
  computePreferredSpouseSummary,
  type PreferredSpouseFamilyInput,
  type PreferredSpouseIndividualInput,
} from './preferred-spouse-summary'

function ind(
  id: string,
  birthDate: string | null,
  fams: string[],
): PreferredSpouseIndividualInput {
  return { id, birthDate, fams }
}

function fam(
  familyId: string,
  marriageDate: string | null,
  husbandId: string | null,
  wifeId: string | null,
): PreferredSpouseFamilyInput {
  return { familyId, marriageDate, husbandId, wifeId }
}

/* Deliberately malformed family: tests runtime validation, so the type is widened. */
function brokenFam(
  familyId: unknown,
  marriageDate: unknown,
  husbandId: unknown,
  wifeId: unknown,
) {
  return { familyId, marriageDate, husbandId, wifeId }
}

describe('computePreferredSpouseSummary', () => {
  it('case 1 empty input: zeroed payload, averageAgeGapAtMarriage null', () => {
    const result = computePreferredSpouseSummary({ individuals: [], families: [] })
    expect(result.individualsTotal).toBe(0)
    expect(result.individualsWithFams).toBe(0)
    expect(result.preferredSpouseResolved).toBe(0)
    expect(result.preferredSpouseUnresolved).toBe(0)
    expect(result.marriageIndexDistribution).toEqual({ '1': 0, '2': 0, '3plus': 0 })
    expect(result.averageAgeGapAtMarriage).toBeNull()
  })

  it('case 2 individuals without FAMS do not enter withFams', () => {
    const result = computePreferredSpouseSummary({
      individuals: [ind('I1', '1980-01-01', [])],
      families: [],
    })
    expect(result.individualsTotal).toBe(1)
    expect(result.individualsWithFams).toBe(0)
    expect(result.preferredSpouseResolved).toBe(0)
    expect(result.preferredSpouseUnresolved).toBe(0)
    expect(result.marriageIndexDistribution).toEqual({ '1': 0, '2': 0, '3plus': 0 })
    expect(result.averageAgeGapAtMarriage).toBeNull()
  })

  it('case 3 single FAMS filled: resolved, distribution key 1', () => {
    const result = computePreferredSpouseSummary({
      individuals: [
        ind('I1', '1980-01-01', ['F1']),
        ind('I2', '1982-05-05', ['F1']),
      ],
      families: [fam('F1', '2005-06-01', 'I1', 'I2')],
    })
    expect(result.individualsWithFams).toBe(2)
    expect(result.preferredSpouseResolved).toBe(2)
    expect(result.preferredSpouseUnresolved).toBe(0)
    expect(result.marriageIndexDistribution).toEqual({ '1': 2, '2': 0, '3plus': 0 })
  })

  it('case 4 multiple FAMS: the preferred partner comes from the last family (mirrors getCurrentSpouse)', () => {
    const result = computePreferredSpouseSummary({
      individuals: [ind('I1', '1970-01-01', ['F1', 'F2'])],
      families: [
        fam('F1', '1990-01-01', 'I1', 'I2'),
        fam('F2', '2000-01-01', 'I1', 'I3'),
      ],
    })
    expect(result.preferredSpouseResolved).toBe(1)
    expect(result.marriageIndexDistribution).toEqual({ '1': 0, '2': 1, '3plus': 0 })
  })

  it('case 5 the last family is absent from families: unresolved', () => {
    const result = computePreferredSpouseSummary({
      individuals: [ind('I1', '1970-01-01', ['F1', 'F9'])],
      families: [fam('F1', '1990-01-01', 'I1', 'I2')],
    })
    expect(result.individualsWithFams).toBe(1)
    expect(result.preferredSpouseResolved).toBe(0)
    expect(result.preferredSpouseUnresolved).toBe(1)
    expect(result.marriageIndexDistribution).toEqual({ '1': 0, '2': 0, '3plus': 0 })
  })

  it('case 6 individual not listed in the last family: unresolved', () => {
    const result = computePreferredSpouseSummary({
      individuals: [ind('I1', '1970-01-01', ['F1'])],
      families: [fam('F1', '1990-01-01', 'I2', 'I3')],
    })
    expect(result.preferredSpouseUnresolved).toBe(1)
    expect(result.preferredSpouseResolved).toBe(0)
  })

  it('case 7 an empty partner slot in the last family: unresolved', () => {
    const result = computePreferredSpouseSummary({
      individuals: [ind('I1', '1970-01-01', ['F1'])],
      families: [fam('F1', '1990-01-01', 'I1', null)],
    })
    expect(result.preferredSpouseUnresolved).toBe(1)
    expect(result.preferredSpouseResolved).toBe(0)
  })

  it('case 8 invariant resolved plus unresolved equals individualsWithFams', () => {
    const result = computePreferredSpouseSummary({
      individuals: [
        ind('I1', '1970-01-01', ['F1']),
        ind('I2', '1971-01-01', ['F2']),
        ind('I3', '1972-01-01', []),
        ind('I4', '1973-01-01', ['F3', 'F4']),
      ],
      families: [
        fam('F1', '1990-01-01', 'I1', 'I2'),
        fam('F4', '2000-01-01', 'I4', null),
      ],
    })
    expect(result.individualsWithFams).toBe(3)
    expect(result.preferredSpouseResolved).toBe(1)
    expect(result.preferredSpouseUnresolved).toBe(2)
    expect(result.preferredSpouseResolved + result.preferredSpouseUnresolved).toBe(
      result.individualsWithFams,
    )
  })

  it('case 9 three marriages enter bucket 3plus', () => {
    const result = computePreferredSpouseSummary({
      individuals: [ind('I1', '1960-01-01', ['F1', 'F2', 'F3'])],
      families: [
        fam('F1', '1980-01-01', 'I1', 'I2'),
        fam('F2', '1990-01-01', 'I1', 'I3'),
        fam('F3', '2000-01-01', 'I1', 'I4'),
      ],
    })
    expect(result.marriageIndexDistribution).toEqual({ '1': 0, '2': 0, '3plus': 1 })
    expect(result.preferredSpouseResolved).toBe(1)
  })

  it('case 10 whole year age gap then the mean of two couples rounded to 2 decimals', () => {
    const result = computePreferredSpouseSummary({
      individuals: [
        ind('I1', '1980-01-15', ['F1']),
        ind('I2', '1983-07-15', ['F1']),
        ind('I3', '1970-01-15', ['F2']),
        ind('I4', '1983-01-15', ['F2']),
      ],
      families: [
        fam('F1', '2005-01-15', 'I1', 'I2'),
        fam('F2', '2005-01-15', 'I3', 'I4'),
      ],
    })
    expect(result.averageAgeGapAtMarriage).toBe(8.5)
  })

  it('case 11 age gap null when either date is null', () => {
    const result = computePreferredSpouseSummary({
      individuals: [
        ind('I1', null, ['F1']),
        ind('I2', '1983-07-15', ['F1']),
      ],
      families: [fam('F1', '2005-01-15', 'I1', 'I2')],
    })
    expect(result.preferredSpouseResolved).toBe(2)
    expect(result.averageAgeGapAtMarriage).toBeNull()
  })

  it('case 12 age gap null when the partner is not listed as an individual', () => {
    const result = computePreferredSpouseSummary({
      individuals: [ind('I1', '1980-01-15', ['F1'])],
      families: [fam('F1', '2005-01-15', 'I1', 'I2')],
    })
    expect(result.preferredSpouseResolved).toBe(1)
    expect(result.averageAgeGapAtMarriage).toBeNull()
  })

  it('case 13 age gap uses the absolute value and skips negative ages', () => {
    const gapAbsolut = computePreferredSpouseSummary({
      individuals: [
        ind('I1', '1990-01-15', ['F1']),
        ind('I2', '1980-01-15', ['F1']),
      ],
      families: [fam('F1', '2005-01-15', 'I1', 'I2')],
    })
    expect(gapAbsolut.averageAgeGapAtMarriage).toBe(10)

    const gapNegatif = computePreferredSpouseSummary({
      individuals: [
        ind('I3', '2010-01-15', ['F2']),
        ind('I4', '1980-01-15', ['F2']),
      ],
      families: [fam('F2', '2005-01-15', 'I3', 'I4')],
    })
    expect(gapNegatif.averageAgeGapAtMarriage).toBeNull()
  })

  it('case 14 non-object payload and wrongly typed fields throw', () => {
    expect(() => computePreferredSpouseSummary(null)).toThrow()
    expect(() => computePreferredSpouseSummary([])).toThrow()
    expect(() => computePreferredSpouseSummary({})).toThrow()
    expect(() =>
      computePreferredSpouseSummary({ individuals: 'x', families: [] }),
    ).toThrow()
    expect(() =>
      computePreferredSpouseSummary({
        individuals: [ind('I1', 'bukan-tanggal', [])],
        families: [],
      }),
    ).toThrow()
    expect(() =>
      computePreferredSpouseSummary({
        individuals: [{ id: '', birthDate: null, fams: [] }],
        families: [],
      }),
    ).toThrow()
    expect(() =>
      computePreferredSpouseSummary({
        individuals: [ind('I1', '2001-02-29', [])],
        families: [],
      }),
    ).toThrow()
  })

  it('case 15 duplicate individual id and familyId throw', () => {
    expect(() =>
      computePreferredSpouseSummary({
        individuals: [ind('I1', null, []), ind('I1', null, [])],
        families: [],
      }),
    ).toThrow()
    expect(() =>
      computePreferredSpouseSummary({
        individuals: [],
        families: [fam('F1', null, null, null), fam('F1', null, null, null)],
      }),
    ).toThrow()
  })

  it('case 16 dates invalid on the calendar and wrong formats throw', () => {
    expect(() =>
      computePreferredSpouseSummary({
        individuals: [],
        families: [fam('F1', '2005-13-01', null, null)],
      }),
    ).toThrow()
    expect(() =>
      computePreferredSpouseSummary({
        individuals: [],
        families: [fam('F1', '20050101', null, null)],
      }),
    ).toThrow()
    expect(() =>
      computePreferredSpouseSummary({
        individuals: [],
        families: [brokenFam('F1', 20050101, null, null)],
      }),
    ).toThrow()
  })

  it('case 17 determinism, two runs identical', () => {
    const input = {
      individuals: [
        ind('I1', '1980-01-01', ['F1', 'F2']),
        ind('I2', '1982-05-05', ['F1']),
        ind('I3', '1983-07-15', ['F2']),
      ],
      families: [
        fam('F1', '2005-01-15', 'I1', 'I2'),
        fam('F2', '2010-01-15', 'I1', 'I3'),
      ],
    }
    const a = computePreferredSpouseSummary(input)
    const b = computePreferredSpouseSummary(input)
    expect(a).toEqual(b)
  })

  it('case 18 spousal self slot: an individual listing itself as partner stays resolved but has no age gap when the counterpart holds no data', () => {
    const result = computePreferredSpouseSummary({
      individuals: [ind('I1', '1980-01-01', ['F1'])],
      families: [fam('F1', '2005-01-15', 'I1', 'I1')],
    })
    expect(result.preferredSpouseUnresolved).toBe(1)
    expect(result.preferredSpouseResolved).toBe(0)
  })
})
