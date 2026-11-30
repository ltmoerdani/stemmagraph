/**
 * Tests for the multi-value RESN composite resolver (GOAL v423 AC1).
 *
 * Gramps evidence contract: the OR merge is the most restrictive on two axes
 * (hidden for read, locked for mutation). Test contract: toStrictEqual, the
 * baseline is structuredClone'd before assertion, deepFreeze because
 * Object.freeze is shallow, and assertions are made without input mutation.
 */

import { describe, expect, it } from 'vitest'
import type { ResnLevel } from './resn.js'
import { resolveResnComposite } from './resn.js'
import { parseResnList } from './resn-list.js'

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const key of Object.getOwnPropertyNames(value)) {
      deepFreeze((value as Record<string, unknown>)[key])
    }
    Object.freeze(value)
  }
  return value
}

/**
 * Run the resolver on frozen input (deepFreeze, not a shallow Object.freeze),
 * then assert the result and assert the input is unchanged against a
 * structuredClone baseline.
 */
function resolveFrozen(
  input: ResnLevel[],
): { result: { hidden: boolean; locked: boolean }; baseline: ResnLevel[] } {
  const baseline = structuredClone(input)
  const frozen = deepFreeze(input)
  const result = resolveResnComposite(frozen)
  expect(input).toStrictEqual(baseline)
  return { result, baseline }
}

describe('resolveResnComposite', () => {
  it('case 1: comma-separated LOCKED,PRIVACY yields locked', () => {
    const input = parseResnList('LOCKED,PRIVACY')
    const { result } = resolveFrozen(input)
    expect(result).toStrictEqual({ hidden: true, locked: true })
  })

  it('case 2: comma-space LOCKED, PRIVACY per the ABNF listDelim', () => {
    const input = parseResnList('LOCKED, PRIVACY')
    const { result } = resolveFrozen(input)
    expect(result).toStrictEqual({ hidden: true, locked: true })
  })

  it('case 3: LOCKED+PRIVACY combined = LOCKED in the composite', () => {
    const input: ResnLevel[] = ['LOCKED', 'PRIVACY']
    const { result } = resolveFrozen(input)
    expect(result).toStrictEqual({ hidden: true, locked: true })
  })

  it('case 4: empty+PRIVACY = PRIVACY, hidden false locked false', () => {
    const input: ResnLevel[] = ['PRIVACY']
    const { result } = resolveFrozen(input)
    expect(result).toStrictEqual({ hidden: false, locked: false })
  })

  it('case 5: CONFIDENTIAL alone = hidden true locked false', () => {
    const input: ResnLevel[] = ['CONFIDENTIAL']
    const { result } = resolveFrozen(input)
    expect(result).toStrictEqual({ hidden: true, locked: false })
  })

  it('case 6: LOCKED alone = hidden true locked true', () => {
    const input: ResnLevel[] = ['LOCKED']
    const { result } = resolveFrozen(input)
    expect(result).toStrictEqual({ hidden: true, locked: true })
  })

  it('case 7: duplicates dedupe idempotently, two calls give the same result', () => {
    const input: ResnLevel[] = ['LOCKED', 'LOCKED', 'PRIVACY', 'LOCKED']
    const first = resolveResnComposite(input)
    const second = resolveResnComposite(input)
    expect(first).toStrictEqual(second)
    expect(first).toStrictEqual({ hidden: true, locked: true })
    expect(second).toStrictEqual({ hidden: true, locked: true })
  })

  it('case 8: an empty string item is rejected with a clear error', () => {
    const input = ['', 'LOCKED'] as unknown as ResnLevel[]
    const baseline = structuredClone(input)
    expect(() => resolveResnComposite(input)).toThrowError(
      'RESN with an empty item rejected: each item must be one of the enumset values CONFIDENTIAL, PRIVACY, or LOCKED',
    )
    expect(input).toStrictEqual(baseline)
  })

  it('case 9: LOCKED+CONFIDENTIAL gives the locked mutation axis and the hidden read axis', () => {
    const input: ResnLevel[] = ['LOCKED', 'CONFIDENTIAL']
    const { result } = resolveFrozen(input)
    expect(result).toStrictEqual({ hidden: true, locked: true })
  })

  it('case 10: an empty list yields an unrestricted composite', () => {
    const input: ResnLevel[] = []
    const { result } = resolveFrozen(input)
    expect(result).toStrictEqual({ hidden: false, locked: false })
  })
})
