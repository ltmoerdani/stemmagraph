// STG v465 unit A1 test: reversal of the at-sign escape on the import side.
// The vendor export doubles the leading @; import must reverse it.
// Cases: '@@Riwayat' becomes '@Riwayat', 'me@example.com' stays,
// '@@' becomes '@', and export-import round-trip is identical.

import { describe, expect, it } from 'vitest'
import { unescapeLineValue } from './lineValueUnescape'
import { placePayload } from './placePayload'

describe('unescapeLineValue import', () => {
  it("'@@Riwayat' di-collapse jadi '@Riwayat'", () => {
    expect(unescapeLineValue('@@Riwayat')).toBe('@Riwayat')
  })

  it("a single @ in the middle stays intact: 'me@example.com'", () => {
    expect(unescapeLineValue('me@example.com')).toBe('me@example.com')
  })

  it("'@@' murni jadi '@'", () => {
    expect(unescapeLineValue('@@')).toBe('@')
  })

  it("a value without an initial escape is passed through as-is: 'Riwayat'", () => {
    expect(unescapeLineValue('Riwayat')).toBe('Riwayat')
  })

  it('an empty string is passed through as-is', () => {
    expect(unescapeLineValue('')).toBe('')
  })
})

describe('roundtrip @Riwayat', () => {
  it("value '@Riwayat' exports as '@@Riwayat' then imports back identically", () => {
    const exported = placePayload('@Riwayat')
    // placePayload returns string | undefined (undefined only for an empty
    // payload); narrow it first so the round-trip assertion is typed as string.
    if (exported === undefined) throw new Error('place payload must be filled')
    expect(exported).toBe('@@Riwayat')
    expect(unescapeLineValue(exported)).toBe('@Riwayat')
  })
})
