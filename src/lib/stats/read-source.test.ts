import { describe, expect, it } from 'vitest'
import {
  DEFAULT_STATS_READ_SOURCE,
  STATS_READ_SOURCE_ENV,
  resolveReadSource,
  type StatsReadSource,
} from './read-source'

describe('read-source v384 read-source switch', () => {
  it('env name contract and default', () => {
    expect(STATS_READ_SOURCE_ENV).toBe('STATS_READ_SOURCE')
    expect(DEFAULT_STATS_READ_SOURCE).toBe<StatsReadSource>('entity')
  })

  it('undefined and empty fall back to the default entity', () => {
    expect(resolveReadSource(undefined)).toBe('entity')
    expect(resolveReadSource('')).toBe('entity')
  })

  it('legacy is selected exactly', () => {
    expect(resolveReadSource('legacy')).toBe('legacy')
  })

  it('an unknown value always falls back to entity (an env typo never disables the route)', () => {
    expect(resolveReadSource('Entity')).toBe('entity')
    expect(resolveReadSource('LEGACY')).toBe('entity')
    expect(resolveReadSource('postgres')).toBe('entity')
    expect(resolveReadSource('entity ')).toBe('entity')
  })
})
