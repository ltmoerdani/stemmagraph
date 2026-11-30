/**
 * Tests for three-level RESN enforcement (GOAL v423 AC2e).
 *
 * PM test contract: toStrictEqual (not toEqual), structuredClone baseline,
 * deepFreeze guard (Object.freeze is shallow). Cases follow the GOAL AC2e
 * contract plus the Gramps evidence contract (most restrictive merge,
 * fail-closed).
 */

import { describe, expect, it } from 'vitest'
import { isResnHidden, isResnLocked, resolveResnEnforcement } from './resn-enforcement.js'
import { parseResnList } from './resn-list.js'
import { resolveResnComposite } from './resn.js'

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const key of Object.getOwnPropertyNames(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key])
    }
    Object.freeze(value)
  }
  return value
}

/** Run enforcement on frozen input, assert the input is unchanged. */
function frozen(verbatim: string | null) {
  const baseline = verbatim === null ? null : structuredClone(verbatim)
  const input = deepFreeze({ resnVerbatim: verbatim })
  const result = resolveResnEnforcement(input)
  expect(input.resnVerbatim).toStrictEqual(baseline)
  return result
}

describe('resolveResnEnforcement', () => {
  it('case 1: composite LOCKED plus PRIVACY = hidden true locked true (most restrictive wins)', () => {
    const result = frozen('LOCKED,PRIVACY')
    expect(result).toStrictEqual({ hidden: true, locked: true })
  })

  it('case 2: an unknown token verbatim = the most restrictive fail-closed', () => {
    const result = frozen('SUPERSECRET')
    expect(result).toStrictEqual({ hidden: true, locked: true })
    expect(isResnHidden({ resnVerbatim: 'SUPERSECRET' })).toBe(true)
    expect(isResnLocked({ resnVerbatim: 'SUPERSECRET' })).toBe(true)
  })

  it('case 3: null, undefined, empty, whitespace = baseline intact', () => {
    expect(resolveResnEnforcement({ resnVerbatim: null })).toStrictEqual({ hidden: false, locked: false })
    expect(resolveResnEnforcement({ resnVerbatim: undefined })).toStrictEqual({ hidden: false, locked: false })
    expect(resolveResnEnforcement({ resnVerbatim: '' })).toStrictEqual({ hidden: false, locked: false })
    expect(resolveResnEnforcement({ resnVerbatim: '   ' })).toStrictEqual({ hidden: false, locked: false })
  })

  it('case 4: LOCKED rejects on the mutation axis (isResnLocked true), CONFIDENTIAL does not', () => {
    expect(isResnLocked({ resnVerbatim: 'LOCKED' })).toBe(true)
    expect(isResnLocked({ resnVerbatim: 'CONFIDENTIAL' })).toBe(false)
    expect(isResnLocked({ resnVerbatim: 'PRIVACY' })).toBe(false)
    expect(isResnLocked({ resnVerbatim: null })).toBe(false)
  })

  it('case 5: CONFIDENTIAL is hidden on the read axis (isResnHidden true), PRIVACY is not', () => {
    expect(isResnHidden({ resnVerbatim: 'CONFIDENTIAL' })).toBe(true)
    expect(isResnHidden({ resnVerbatim: 'LOCKED' })).toBe(true)
    expect(isResnHidden({ resnVerbatim: 'PRIVACY' })).toBe(false)
    expect(isResnHidden({ resnVerbatim: null })).toBe(false)
  })

  it('case 6: enforcement is consistent with the AC1 composite resolver for every combination', () => {
    const combos = ['CONFIDENTIAL', 'PRIVACY', 'LOCKED', 'CONFIDENTIAL,PRIVACY', 'CONFIDENTIAL, LOCKED', 'LOCKED,PRIVACY', 'CONFIDENTIAL,PRIVACY,LOCKED']
    for (const raw of combos) {
      const expected = resolveResnComposite(parseResnList(raw))
      expect(frozen(raw)).toStrictEqual(expected)
    }
  })

  it('case 7: a mix of known and unknown stays fail-closed, most restrictive', () => {
    const result = frozen('LOCKED,WEIRD_TOKEN')
    expect(result).toStrictEqual({ hidden: true, locked: true })
  })

  it('case 8: case-tolerant parse still recognizes lowercase locked', () => {
    const result = frozen('locked')
    expect(result).toStrictEqual({ hidden: true, locked: true })
  })
})
