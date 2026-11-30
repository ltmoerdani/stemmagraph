import { describe, expect, it } from 'vitest'

import { computePartnershipReach } from './partnership-reach'
import type { PartnershipPair } from './partnership-reach'

function p(pairId: string, a: string, b: string): PartnershipPair {
  return { pairId, a, b }
}

describe('computePartnershipReach', () => {
  it('case 1: happy path, a single chain of four people', () => {
    const result = computePartnershipReach([
      p('m1', 'a', 'b'),
      p('m2', 'b', 'c'),
      p('m3', 'c', 'd'),
    ])
    expect(result.componentCount).toBe(1)
    expect(result.largestGroup).not.toBeNull()
    expect(result.largestGroup?.members).toEqual(['a', 'b', 'c', 'd'])
    expect(result.largestGroup?.edges).toBe(3)
    expect(result.largestGroup?.hubId).toBe('b')
    expect(result.largestGroup?.hubDegree).toBe(2)
  })

  it('case 2: a component of two people rejected by the threshold of 3', () => {
    const result = computePartnershipReach([p('m1', 'a', 'b')])
    expect(result.largestGroup).toBeNull()
    expect(result.componentCount).toBe(0)
  })

  it('case 3: two components pass, the largest wins', () => {
    const result = computePartnershipReach([
      p('m1', 'a', 'b'),
      p('m2', 'b', 'c'),
      p('m3', 'x', 'y'),
    ])
    expect(result.componentCount).toBe(1)
    expect(result.largestGroup?.members).toEqual(['a', 'b', 'c'])
  })

  it('case 4: equal size component tie picks the smallest xref', () => {
    const result = computePartnershipReach([
      p('m1', 'z', 'y'),
      p('m2', 'y', 'x'),
      p('m3', 'c', 'b'),
      p('m4', 'b', 'a'),
    ])
    expect(result.componentCount).toBe(2)
    expect(result.largestGroup?.members).toEqual(['a', 'b', 'c'])
  })

  it('case 5: edge count correct on a star graph', () => {
    const result = computePartnershipReach([
      p('m1', 'hub', 's1'),
      p('m2', 'hub', 's2'),
      p('m3', 'hub', 's3'),
      p('m4', 'hub', 's4'),
    ])
    expect(result.largestGroup?.members).toEqual(['hub', 's1', 's2', 's3', 's4'])
    expect(result.largestGroup?.edges).toBe(4)
  })

  it('case 6: hub picks the highest degree', () => {
    const result = computePartnershipReach([
      p('m1', 'hub', 's1'),
      p('m2', 'hub', 's2'),
      p('m3', 's1', 's3'),
    ])
    expect(result.largestGroup?.hubId).toBe('hub')
    expect(result.largestGroup?.hubDegree).toBe(2)
  })

  it('case 7: hub degree tie picks the smallest id', () => {
    const result = computePartnershipReach([
      p('m1', 'b', 'a'),
      p('m2', 'b', 'c'),
      p('m3', 'd', 'a'),
      p('m4', 'd', 'c'),
    ])
    expect(result.largestGroup?.hubDegree).toBe(2)
    expect(result.largestGroup?.hubId).toBe('a')
  })

  it('case 8: longestChain on a fully straight chain', () => {
    const result = computePartnershipReach([
      p('m1', 'a', 'b'),
      p('m2', 'b', 'c'),
      p('m3', 'c', 'd'),
    ])
    expect(result.largestGroup?.longestChain).toEqual(['a', 'b', 'c', 'd'])
  })

  it('case 9: Y branch, the chain picks the diameter', () => {
    const result = computePartnershipReach([
      p('m1', 'a', 'b'),
      p('m2', 'b', 'c'),
      p('m3', 'c', 'd'),
      p('m4', 'c', 'e'),
    ])
    const chain = result.largestGroup?.longestChain
    expect(chain?.length).toBe(4)
    expect(chain?.[0]).toBe('a')
    expect(chain?.[3]).toBe('d')
    expect(chain?.[3]).toBe('d')
  })

  it('case 10: orientation normalisation, mirrored input yields the same chain result', () => {
    const base = [
      p('m1', 'a', 'b'),
      p('m2', 'b', 'c'),
      p('m3', 'c', 'd'),
    ]
    const mirrored = [
      p('m1', 'd', 'c'),
      p('m2', 'c', 'b'),
      p('m3', 'b', 'a'),
    ]
    const one = computePartnershipReach(base)
    const two = computePartnershipReach(mirrored)
    expect(one.largestGroup?.longestChain).toEqual(two.largestGroup?.longestChain)
  })

  it('case 11: determinism with shuffled input order', () => {
    const ordered = [
      p('m1', 'a', 'b'),
      p('m2', 'b', 'c'),
      p('m3', 'c', 'd'),
      p('m4', 'd', 'e'),
    ]
    const shuffled = [ordered[3], ordered[0], ordered[2], ordered[1]]
    const one = computePartnershipReach(ordered)
    const two = computePartnershipReach(shuffled)
    expect(two).toEqual(one)
  })

  it('case 12: parser throws when a pair is not an object, with a prefixed index', () => {
    expect(() =>
      computePartnershipReach([p('m1', 'a', 'b'), null as unknown as PartnershipPair]),
    ).toThrowError(/^partnership-reach\[1\]/)
  })

  it('case 13: parser throws when a equals b', () => {
    expect(() => computePartnershipReach([p('m1', 'a', 'a')])).toThrowError(
      /^partnership-reach\[0\]/,
    )
  })

  it('case 14: parser throws on a duplicate pairId', () => {
    expect(() =>
      computePartnershipReach([p('m1', 'a', 'b'), p('m1', 'c', 'd')]),
    ).toThrowError(/^partnership-reach\[1\]/)
  })

  it('case 15: parser throws when a field is not a string', () => {
    expect(() =>
      computePartnershipReach([
        { pairId: 1, a: 'a', b: 'b' } as unknown as PartnershipPair,
      ]),
    ).toThrowError(/^partnership-reach\[0\]/)
  })

  it('case 16: duplicate edge dedupe counted once', () => {
    const result = computePartnershipReach([
      p('m1', 'a', 'b'),
      p('m2', 'b', 'a'),
      p('m3', 'b', 'c'),
    ])
    expect(result.largestGroup?.members).toEqual(['a', 'b', 'c'])
    expect(result.largestGroup?.edges).toBe(2)
  })

  it('case 17: empty input without throw', () => {
    const result = computePartnershipReach([])
    expect(result.largestGroup).toBeNull()
    expect(result.componentCount).toBe(0)
  })

  it('case 18: componentCount counts every component passing the threshold', () => {
    const result = computePartnershipReach([
      p('m1', 'a', 'b'),
      p('m2', 'b', 'c'),
      p('m3', 'x', 'y'),
      p('m4', 'y', 'z'),
      p('m5', 'z', 'w'),
      p('m6', 'p', 'q'),
    ])
    expect(result.componentCount).toBe(2)
    expect(result.largestGroup?.members).toEqual(['w', 'x', 'y', 'z'])
  })
})
