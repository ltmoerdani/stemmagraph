import { describe, it, expect } from 'vitest'
import {
  computeChildlessFamilies,
} from './childless-families'

const entry = (label: string, value: number) => ({ label, value })

describe('computeChildlessFamilies', () => {
  it('empty array yields total 0 and empty classes without throw', () => {
    const res = computeChildlessFamilies([])
    expect(res.total).toBe(0)
    expect(res.classes).toEqual([])
  })

  it('single entry: total and classes follow the input', () => {
    const res = computeChildlessFamilies([entry('No children', 5)])
    expect(res.total).toBe(5)
    expect(res.classes).toEqual([
      { label: 'No children', value: 5, kind: 'other' },
    ])
  })

  it('two entries: order preserved as given', () => {
    const res = computeChildlessFamilies([
      entry('Family childless', 3),
      entry('Have children', 7),
    ])
    expect(res.total).toBe(10)
    expect(res.classes.map((c) => c.label)).toEqual([
      'Family childless',
      'Have children',
    ])
  })

  it('total sums every value accurately', () => {
    const res = computeChildlessFamilies([
      entry('Have children', 12),
      entry('Childless', 4),
      entry('Unknown', 9),
    ])
    expect(res.total).toBe(25)
  })

  it('childless kind mapping: the label contains childless with no qualifier', () => {
    const res = computeChildlessFamilies([entry('Childless family', 2)])
    expect(res.classes[0].kind).toBe('childless')
  })

  it('withChildren kind mapping: the have children variant', () => {
    const res = computeChildlessFamilies([entry('Have children', 1)])
    expect(res.classes[0].kind).toBe('withChildren')
  })

  it('withChildren kind mapping: the with children and has children variants', () => {
    const res = computeChildlessFamilies([
      entry('With children', 1),
      entry('Has children', 1),
    ])
    expect(res.classes.map((c) => c.kind)).toEqual([
      'withChildren',
      'withChildren',
    ])
  })

  it('mixed-case kind mapping: case-insensitive', () => {
    const res = computeChildlessFamilies([entry('HAVE CHILDREN', 2)])
    expect(res.classes[0].kind).toBe('withChildren')
  })

  it('other kind mapping: any other label stays neutral', () => {
    const res = computeChildlessFamilies([entry('No children', 2)])
    expect(res.classes[0].kind).toBe('other')
  })

  it('normalises hyphens and excess whitespace', () => {
    const res = computeChildlessFamilies([
      entry('Childless   family', 1),
      entry('With  children', 1),
    ])
    expect(res.classes.map((c) => c.kind)).toEqual([
      'childless',
      'withChildren',
    ])
  })

  it('non-array input throws a prefixed Error', () => {
    expect(() => computeChildlessFamilies('nope')).toThrowError(
      /^childless-families:/,
    )
  })

  it('non-object entry throws a prefixed Error', () => {
    expect(() => computeChildlessFamilies([42])).toThrowError(
      /^childless-families:/,
    )
  })

  it('empty label throws a prefixed Error', () => {
    expect(() => computeChildlessFamilies([entry('   ', 1)]))
      .toThrowError(/^childless-families:/)
  })

  it('a non-string label throws a prefixed Error', () => {
    expect(() =>
      computeChildlessFamilies([{ label: 7, value: 1 }]),
    ).toThrowError(/^childless-families:/)
  })

  it('negative value throws a prefixed Error', () => {
    expect(() => computeChildlessFamilies([entry('Childless', -1)]))
      .toThrowError(/^childless-families:/)
  })

  it('a fractional value throws a prefixed Error', () => {
    expect(() => computeChildlessFamilies([entry('Childless', 1.5)]))
      .toThrowError(/^childless-families:/)
  })
})
