// Share link token and password tests (ADR 0010).
//
// Two invariants:
// 1. Token: CSPRNG, base64url, consistent length, no duplicates
//    across a large sample.
// 2. Password: the stored hash is NOT plaintext, is bcrypt formatted,
//    verification accepts the correct password and rejects wrong ones, and
//    the validator rejects out-of-bounds input before hashing happens.

import { describe, expect, it } from 'vitest'
import {
  generateShareToken,
  SHARE_TOKEN_ENTROPY_BITS,
  SHARE_TOKEN_ENTROPY_BYTES,
} from './token'
import {
  hashSharePassword,
  isValidSharePassword,
  SHARE_PASSWORD_BCRYPT_ROUNDS,
  verifySharePassword,
} from './password'

describe('generateShareToken', () => {
  it('produces pure base64url without padding', () => {
    for (let i = 0; i < 50; i += 1) {
      expect(generateShareToken()).toMatch(/^[A-Za-z0-9_-]+$/)
    }
  })

  it('length is consistent with 256 bits of entropy', () => {
    expect(SHARE_TOKEN_ENTROPY_BITS).toBe(256)
    expect(SHARE_TOKEN_ENTROPY_BYTES).toBe(32)
    // 32 bytes base64url: 43 characters, no '=' padding.
    const token = generateShareToken()
    expect(token).toHaveLength(43)
  })

  it('produces no duplicates across 2000 samples', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 2000; i += 1) seen.add(generateShareToken())
    expect(seen.size).toBe(2000)
  })
})

describe('share password: hash is not plaintext', () => {
  it('the stored hash differs from the plaintext and is bcrypt formatted', async () => {
    const plain = 'rahasia-keluarga-123'
    const hash = await hashSharePassword(plain)
    expect(hash).not.toBe(plain)
    expect(hash).not.toContain(plain)
    expect(hash.startsWith('$2')).toBe(true)
    expect(hash).toHaveLength(60)
  })

  it('two hashes of the same plaintext are not identical (random salt)', async () => {
    const a = await hashSharePassword('password-sama')
    const b = await hashSharePassword('password-sama')
    expect(a).not.toBe(b)
  })

  it('verification accepts the correct password and rejects wrong ones', async () => {
    const hash = await hashSharePassword('kunci-pohon')
    expect(await verifySharePassword('kunci-pohon', hash)).toBe(true)
    expect(await verifySharePassword('kunci-pohon ', hash)).toBe(false)
    expect(await verifySharePassword('Kunci-Pohon', hash)).toBe(false)
    expect(await verifySharePassword('', hash)).toBe(false)
  })

  it('a corrupted hash returns false instead of exploding', async () => {
    expect(await verifySharePassword('apa-aja', 'bukan-bcrypt')).toBe(false)
    expect(await verifySharePassword('apa-aja', '')).toBe(false)
  })

  it('bcrypt rounds match the documented constant', async () => {
    expect(SHARE_PASSWORD_BCRYPT_ROUNDS).toBe(10)
    const hash = await hashSharePassword('cek-rounds')
    expect(hash.slice(4, 6)).toBe('10')
  })
})

describe('isValidSharePassword', () => {
  it('rejected before hashing: non-string, too short, too long', () => {
    expect(isValidSharePassword(undefined)).toBe(false)
    expect(isValidSharePassword(null)).toBe(false)
    expect(isValidSharePassword(12345678)).toBe(false)
    expect(isValidSharePassword('')).toBe(false)
    expect(isValidSharePassword('pendek')).toBe(false)
    expect(isValidSharePassword('a'.repeat(73))).toBe(false)
  })

  it('accepts strings within bounds, including unicode', () => {
    expect(isValidSharePassword('sandi-panjang-ok')).toBe(true)
    expect(isValidSharePassword('pass word with spaces')).toBe(true)
    expect(isValidSharePassword('sandi-é-unicode')).toBe(true)
    expect(isValidSharePassword('a'.repeat(72))).toBe(true)
  })
})
