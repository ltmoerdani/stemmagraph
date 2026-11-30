/**
 * Tests for parseResnList/serializeResnList/resnListToPrivacyStatus (v130-i).
 *
 * Cases follow the notes/298 contract and the official maximal70.ged testfile
 * form ('CONFIDENTIAL, LOCKED' with a comma-space).
 */

import { describe, expect, it } from 'vitest'
import {
  parseResnList,
  resnListToPrivacyStatus,
  serializeResnList,
} from './resn-list.js'

describe('parseResnList', () => {
  it('case 1 notes/298: RESN CONFIDENTIAL, LOCKED yields 2 values', () => {
    // The '1 RESN CONFIDENTIAL, LOCKED' line on import: the payload value
    // 'CONFIDENTIAL, LOCKED' parses into two enumset levels.
    expect(parseResnList('CONFIDENTIAL, LOCKED')).toEqual([
      'CONFIDENTIAL',
      'LOCKED',
    ])
  })

  it('tolerates a separator with no space per the ABNF listDelim', () => {
    expect(parseResnList('CONFIDENTIAL,LOCKED')).toEqual([
      'CONFIDENTIAL',
      'LOCKED',
    ])
  })

  it('tolerates lowercase', () => {
    expect(parseResnList('confidential')).toEqual(['CONFIDENTIAL'])
  })

  it('a single PRIVACY value', () => {
    expect(parseResnList('PRIVACY')).toEqual(['PRIVACY'])
  })

  it('an unknown item is ignored without error', () => {
    expect(parseResnList('CONFIDENTIAL, WEIRD, LOCKED')).toEqual([
      'CONFIDENTIAL',
      'LOCKED',
    ])
  })

  it('null returns an empty array', () => {
    expect(parseResnList(null)).toEqual([])
  })

  it('undefined returns an empty array', () => {
    expect(parseResnList(undefined)).toEqual([])
  })

  it('an empty string returns an empty array', () => {
    expect(parseResnList('')).toEqual([])
  })

  it('an empty item from a double comma is dropped', () => {
    expect(parseResnList('LOCKED, , CONFIDENTIAL')).toEqual([
      'LOCKED',
      'CONFIDENTIAL',
    ])
  })
})

describe('serializeResnList', () => {
  it('identity round-trip with the maximal70 comma-space', () => {
    const raw = 'CONFIDENTIAL, LOCKED'
    expect(serializeResnList(parseResnList(raw))).toBe(raw)
  })

  it('an empty array returns an empty string', () => {
    expect(serializeResnList([])).toBe('')
  })

  it('a single value with no separator', () => {
    expect(serializeResnList(['PRIVACY'])).toBe('PRIVACY')
  })
})

describe('resnListToPrivacyStatus', () => {
  it('a single CONFIDENTIAL gives private', () => {
    expect(resnListToPrivacyStatus(['CONFIDENTIAL'])).toBe('private')
  })

  it('a single PRIVACY gives private', () => {
    expect(resnListToPrivacyStatus(['PRIVACY'])).toBe('private')
  })

  it('a single LOCKED gives private', () => {
    expect(resnListToPrivacyStatus(['LOCKED'])).toBe('private')
  })

  it('a CONFIDENTIAL+LOCKED combination gives private', () => {
    expect(resnListToPrivacyStatus(['CONFIDENTIAL', 'LOCKED'])).toBe('private')
  })

  it('an empty array gives null per the asymmetric safe default of v128', () => {
    expect(resnListToPrivacyStatus([])).toBeNull()
  })
})
