import { describe, expect, it } from 'vitest'
import {
  durationDistribution,
  getMarriageDurationExtremes,
  longestMarriageRecord,
  parseMarriageDurationFamilies,
  shortestMarriageRecord,
} from './marriage-duration'
import type { MarriageDurationDate } from './marriage-duration'

function d(y: number, m: number, day: number): MarriageDurationDate {
  return { dateKind: 'EXACT', yearStart: y, monthStart: m, dayStart: day }
}
function approx(y: number, m: number, day: number): MarriageDurationDate {
  return { dateKind: 'APPROXIMATE', yearStart: y, monthStart: m, dayStart: day }
}
function fam(
  familyId: string,
  marriage: MarriageDurationDate,
  extra: Partial<{
    divorce: MarriageDurationDate
    s1: MarriageDurationDate
    s2: MarriageDurationDate
  }> = {},
) {
  return {
    familyId,
    marriageDate: marriage,
    divorceDate: extra.divorce ?? null,
    spouse1DeathDate: extra.s1 ?? null,
    spouse2DeathDate: extra.s2 ?? null,
  }
}

describe('marriage duration extremes (v331 phase i)', () => {
  it('case 1: empty input, 7 empty distribution buckets and no extremes', () => {
    expect(durationDistribution([]).buckets).toHaveLength(7)
    expect(durationDistribution([]).buckets.every((b) => b.count === 0)).toBe(true)
    expect(longestMarriageRecord([])).toBeNull()
    expect(shortestMarriageRecord([])).toBeNull()
    expect(getMarriageDurationExtremes([])).toEqual({ shortest: [], longest: [] })
  })

  it('case 2: the parser accepts a JSON string and a plain array', () => {
    const payload = JSON.stringify([fam('F1', d(2000, 1, 1))])
    expect(parseMarriageDurationFamilies(payload)).toHaveLength(1)
    expect(parseMarriageDurationFamilies([fam('F1', d(2000, 1, 1))])).toHaveLength(1)
  })

  it('case 3: throws when the payload is not an array', () => {
    expect(() => parseMarriageDurationFamilies('bukan json')).toThrow()
    expect(() => parseMarriageDurationFamilies(42)).toThrow()
    expect(() => parseMarriageDurationFamilies({})).toThrow()
  })

  it('case 4: throws when an element is not an object', () => {
    expect(() => parseMarriageDurationFamilies([null])).toThrow()
    expect(() => parseMarriageDurationFamilies(['x'])).toThrow()
    expect(() => parseMarriageDurationFamilies([5])).toThrow()
  })

  it('case 5: throws when familyId is missing and when marriageDate is missing', () => {
    expect(() => parseMarriageDurationFamilies([{ marriageDate: d(2000, 1, 1) }])).toThrow()
    expect(() => parseMarriageDurationFamilies([{ familyId: 'F1' }])).toThrow()
  })

  it('case 6: non-EXACT or partial marriageDate, record silently dropped from distribution and extremes', () => {
    const rows = [
      fam('F1', approx(2000, 1, 1), { divorce: d(2010, 1, 1) }),
      fam('F2', { dateKind: 'EXACT', yearStart: 2000, monthStart: null, dayStart: 1 }, { divorce: d(2010, 1, 1) }),
    ]
    expect(durationDistribution(rows).buckets.every((b) => b.count === 0)).toBe(true)
    expect(longestMarriageRecord(rows)).toBeNull()
  })

  it('case 7: bucket edges, years 0 lands in 0-9, 60 and 61 land in 60+', () => {
    const rows = [
      fam('F0', d(2000, 1, 1), { divorce: d(2000, 7, 1) }),
      fam('F60', d(2000, 1, 1), { divorce: d(2060, 1, 1) }),
      fam('F61', d(2000, 1, 1), { divorce: d(2061, 1, 1) }),
    ]
    const b = durationDistribution(rows).buckets
    expect(b.find((x) => x.band === '0-9')?.count).toBe(1)
    expect(b.find((x) => x.band === '50-59')?.count).toBe(0)
    expect(b.find((x) => x.band === '60+')?.count).toBe(2)
  })

  it('case 8: an end exactly on the anniversary yields whole years', () => {
    const row = fam('F1', d(2000, 3, 15), { divorce: d(2020, 3, 15) })
    expect(longestMarriageRecord([row])?.years).toBe(20)
  })

  it('case 9: an end before or equal to MARR is not a candidate', () => {
    const rows = [
      fam('F1', d(2000, 1, 1), { divorce: d(1999, 1, 1) }),
      fam('F2', d(2000, 1, 1), { s1: d(2000, 1, 1) }),
    ]
    expect(durationDistribution(rows).buckets.every((x) => x.count === 0)).toBe(true)
    expect(longestMarriageRecord(rows)).toBeNull()
  })

  it('case 10: DIV later than death, endReason stays death (smallest candidate)', () => {
    const row = fam('F1', d(2000, 1, 1), { divorce: d(2015, 1, 1), s1: d(2005, 1, 1), s2: d(2012, 1, 1) })
    expect(longestMarriageRecord([row])?.endReason).toBe('death')
    expect(longestMarriageRecord([row])?.years).toBe(5)
  })

  it('case 11: no end candidate, record dropped; non-EXACT DIV treated as null', () => {
    const rows = [
      fam('F1', d(2000, 1, 1)),
      fam('F2', d(2000, 1, 1), { divorce: approx(2010, 1, 1) }),
    ]
    expect(durationDistribution(rows).buckets.every((x) => x.count === 0)).toBe(true)
    expect(getMarriageDurationExtremes(rows)).toEqual({ shortest: [], longest: [] })
  })

  it('case 12: equal years tie-break, the smallest familyId wins in longest', () => {
    const rows = [
      fam('FZ', d(2000, 1, 1), { divorce: d(2020, 1, 1) }),
      fam('FA', d(2000, 1, 1), { divorce: d(2020, 1, 2) }),
    ]
    expect(longestMarriageRecord(rows)?.familyId).toBe('FA')
  })

  it('case 13: 90 year cap, years 91 dropped from longest and extremes', () => {
    const rows = [
      fam('F91', d(1900, 1, 1), { divorce: d(1991, 1, 1) }),
      fam('F30', d(2000, 1, 1), { divorce: d(2030, 1, 1) }),
    ]
    expect(longestMarriageRecord(rows)?.familyId).toBe('F30')
    expect(getMarriageDurationExtremes(rows, 3).longest.map((x) => x.familyId)).toEqual(['F30'])
  })

  it('case 14: shortest uses days, days 0 dropped', () => {
    const rows = [
      fam('F1', d(2000, 1, 1), { divorce: d(2000, 1, 1) }),
      fam('F2', d(2000, 1, 1), { divorce: d(2000, 1, 11) }),
      fam('F3', d(2000, 1, 1), { divorce: d(2000, 1, 21) }),
    ]
    const sh = shortestMarriageRecord(rows)
    expect(sh?.familyId).toBe('F2')
    expect(sh?.days).toBe(10)
    expect(sh?.years).toBe(0)
  })

  it('case 15: top-N without duplicating familyId across the two columns, longest takes priority', () => {
    const rows = [
      fam('F1', d(2000, 1, 1), { divorce: d(2030, 1, 1) }),
      fam('F2', d(2000, 1, 1), { divorce: d(2000, 1, 5) }),
      fam('F3', d(2000, 1, 1), { divorce: d(2000, 1, 9) }),
    ]
    const ex = getMarriageDurationExtremes(rows, 2)
    const ids = [...ex.shortest.map((x) => x.familyId), ...ex.longest.map((x) => x.familyId)]
    expect(new Set(ids).size).toBe(ids.length)
    expect(ex.longest[0]?.familyId).toBe('F1')
    expect(ex.shortest.map((x) => x.familyId)).not.toContain('F1')
    expect(ex.shortest.map((x) => x.familyId)).toEqual(['F2', 'F3'])
  })

  it('case 16: a specific divorce endReason matches the smallest candidate exactly', () => {
    const row = fam('F1', d(2000, 1, 1), { divorce: d(2010, 1, 1), s2: d(2020, 1, 1) })
    expect(longestMarriageRecord([row])?.endReason).toBe('divorce')
  })
})
