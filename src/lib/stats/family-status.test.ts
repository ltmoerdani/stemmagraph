import { describe, it, expect } from 'vitest'
import {
  computeFamilyStatus,
  type FamilyStatusResult,
} from './family-status'

const entry = (maritalStatus: string) => ({ maritalStatus })

const labelsOf = (res: FamilyStatusResult) => res.classes.map((c) => c.label)
const valueOf = (res: FamilyStatusResult, kind: string) => {
  const found = res.classes.find((c) => c.kind === kind)
  return found === undefined ? -1 : found.value
}

describe('computeFamilyStatus', () => {
  it('empty array yields total 0 and four zeroed entries without throw', () => {
    const res = computeFamilyStatus([])
    expect(res.total).toBe(0)
    expect(res.classes).toEqual([
      { label: 'Married', value: 0, kind: 'married' },
      { label: 'Single', value: 0, kind: 'single' },
      { label: 'Widowed', value: 0, kind: 'widowed' },
      { label: 'Divorced', value: 0, kind: 'divorced' },
    ])
  })

  it('single married entry: married value 1, the rest 0', () => {
    const res = computeFamilyStatus([entry('married')])
    expect(res.total).toBe(1)
    expect(valueOf(res, 'married')).toBe(1)
    expect(valueOf(res, 'single')).toBe(0)
    expect(valueOf(res, 'widowed')).toBe(0)
    expect(valueOf(res, 'divorced')).toBe(0)
  })

  it('single single entry: single value 1, the rest 0', () => {
    const res = computeFamilyStatus([entry('single')])
    expect(res.total).toBe(1)
    expect(valueOf(res, 'single')).toBe(1)
    expect(valueOf(res, 'married')).toBe(0)
  })

  it('single widowed entry: widowed value 1, the rest 0', () => {
    const res = computeFamilyStatus([entry('widowed')])
    expect(res.total).toBe(1)
    expect(valueOf(res, 'widowed')).toBe(1)
    expect(valueOf(res, 'married')).toBe(0)
  })

  it('single divorced entry: divorced value 1, the rest 0', () => {
    const res = computeFamilyStatus([entry('divorced')])
    expect(res.total).toBe(1)
    expect(valueOf(res, 'divorced')).toBe(1)
    expect(valueOf(res, 'married')).toBe(0)
  })

  it('mix of two kinds: only the related kind is filled', () => {
    const res = computeFamilyStatus([
      entry('married'),
      entry('married'),
      entry('divorced'),
    ])
    expect(res.total).toBe(3)
    expect(valueOf(res, 'married')).toBe(2)
    expect(valueOf(res, 'divorced')).toBe(1)
    expect(valueOf(res, 'single')).toBe(0)
    expect(valueOf(res, 'widowed')).toBe(0)
  })

  it('a mix of all four kinds at once', () => {
    const res = computeFamilyStatus([
      entry('married'),
      entry('single'),
      entry('widowed'),
      entry('divorced'),
      entry('married'),
      entry('widowed'),
    ])
    expect(res.total).toBe(6)
    expect(valueOf(res, 'married')).toBe(2)
    expect(valueOf(res, 'single')).toBe(1)
    expect(valueOf(res, 'widowed')).toBe(2)
    expect(valueOf(res, 'divorced')).toBe(1)
  })

  it('total sums the four entry values accurately', () => {
    const input = [
      ...Array.from({ length: 12 }, () => entry('married')),
      ...Array.from({ length: 4 }, () => entry('single')),
      ...Array.from({ length: 9 }, () => entry('widowed')),
      ...Array.from({ length: 3 }, () => entry('divorced')),
    ]
    const res = computeFamilyStatus(input)
    expect(res.total).toBe(28)
    expect(res.classes.reduce((acc, c) => acc + c.value, 0)).toBe(res.total)
  })

  it('case-insensitive: MARRIED and Widowed still counted', () => {
    const res = computeFamilyStatus([entry('MARRIED'), entry('Widowed')])
    expect(res.total).toBe(2)
    expect(valueOf(res, 'married')).toBe(1)
    expect(valueOf(res, 'widowed')).toBe(1)
  })

  it('edge whitespace trimmed: spaced values stay canonical', () => {
    const res = computeFamilyStatus([entry('  single  ')])
    expect(res.total).toBe(1)
    expect(valueOf(res, 'single')).toBe(1)
  })

  it('output order stays Married Single Widowed Divorced whatever the input holds', () => {
    const res = computeFamilyStatus([
      entry('divorced'),
      entry('widowed'),
      entry('single'),
      entry('married'),
    ])
    expect(labelsOf(res)).toEqual(['Married', 'Single', 'Widowed', 'Divorced'])
  })

  it('every entry carries a matching kind without a class property', () => {
    const res = computeFamilyStatus([entry('married')])
    for (const c of res.classes) {
      expect(Object.keys(c).sort()).toEqual(['kind', 'label', 'value'])
    }
  })

  it('throws when input is not an array', () => {
    expect(() => computeFamilyStatus('married')).toThrowError(/family-status:/)
    expect(() => computeFamilyStatus({ maritalStatus: 'married' })).toThrowError(
      /family-status:/,
    )
    expect(() => computeFamilyStatus(undefined)).toThrowError(/family-status:/)
  })

  it('throws when an entry is not an object, with index', () => {
    expect(() => computeFamilyStatus([42])).toThrowError(/family-status:/)
    expect(() => computeFamilyStatus(['married'])).toThrowError(/family-status:/)
    expect(() => computeFamilyStatus([null])).toThrowError(/family-status:/)
  })

  it('throws when maritalStatus is not a string', () => {
    expect(() => computeFamilyStatus([{ maritalStatus: 1 }])).toThrowError(
      /family-status:/,
    )
    expect(() => computeFamilyStatus([{ maritalStatus: null }])).toThrowError(
      /family-status:/,
    )
    expect(() => computeFamilyStatus([{}])).toThrowError(/family-status:/)
  })

  it('throws when the value is unknown such as engaged', () => {
    expect(() => computeFamilyStatus([entry('engaged')])).toThrowError(
      /family-status: maritalStatus value is not canonical: engaged/,
    )
  })

  it('throws when the entry is an array even if it holds maritalStatus', () => {
    expect(() =>
      computeFamilyStatus([['married'] as unknown as Record<string, unknown>]),
    ).toThrowError(/family-status:/)
  })

  it('result deterministic for identical input', () => {
    const input = [entry('married'), entry('single')]
    expect(computeFamilyStatus(input)).toEqual(computeFamilyStatus(input))
  })
})
