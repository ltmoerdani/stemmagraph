import { describe, expect, it } from 'vitest'
import {
  filterResnForExport,
  resolveExportResn,
} from './resn-export-filter'

describe('filterResnForExport', () => {
  it('drops a single CONFIDENTIAL', () => {
    expect(filterResnForExport(['CONFIDENTIAL'])).toEqual([])
  })

  it('drops only CONFIDENTIAL among multi-values', () => {
    expect(filterResnForExport(['PRIVACY', 'CONFIDENTIAL', 'LOCKED'])).toEqual([
      'PRIVACY',
      'LOCKED',
    ])
  })

  it('PRIVACY passes the export stage', () => {
    expect(filterResnForExport(['PRIVACY'])).toEqual(['PRIVACY'])
  })

  it('LOCKED passes the export stage', () => {
    expect(filterResnForExport(['LOCKED'])).toEqual(['LOCKED'])
  })

  it('null yields an empty array', () => {
    expect(filterResnForExport(null)).toEqual([])
  })

  it('undefined yields an empty array', () => {
    expect(filterResnForExport(undefined)).toEqual([])
  })

  it('an empty string is dropped after normalization', () => {
    expect(filterResnForExport([''])).toEqual([])
  })

  it('comma multi-token values are parsed and filtered', () => {
    expect(filterResnForExport(['CONFIDENTIAL, LOCKED'])).toEqual(['LOCKED'])
  })

  it('dedupe keeps the first-appearance order', () => {
    expect(filterResnForExport(['PRIVACY', 'LOCKED', 'PRIVACY'])).toEqual([
      'PRIVACY',
      'LOCKED',
    ])
  })

  it('idempotent: filtering twice equals filtering once', () => {
    const input = ['CONFIDENTIAL', 'PRIVACY, LOCKED', 'PRIVACY']
    const once = filterResnForExport(input)
    expect(filterResnForExport(once)).toEqual(once)
  })
})

describe('resolveExportResn', () => {
  it('event RESN wins over record RESN', () => {
    expect(
      resolveExportResn({ resn: 'PRIVACY', resnMulti: ['CONFIDENTIAL'] }),
    ).toEqual(['PRIVACY'])
    expect(
      resolveExportResn({ resn: 'CONFIDENTIAL', resnMulti: ['LOCKED'] }),
    ).toEqual([])
  })

  it('a null input yields an empty array', () => {
    expect(resolveExportResn(null)).toEqual([])
  })

  it('a CONFIDENTIAL-only record RESN yields an empty array', () => {
    expect(
      resolveExportResn({ resn: null, resnMulti: ['CONFIDENTIAL'] }),
    ).toEqual([])
  })

  it('an event PRIVACY with a record CONFIDENTIAL uses the event', () => {
    expect(
      resolveExportResn({ resn: 'PRIVACY', resnMulti: ['CONFIDENTIAL', 'LOCKED'] }),
    ).toEqual(['PRIVACY'])
  })
})
