import { describe, expect, it } from 'vitest'

import { apiKeyError, maskApiKey } from './byo-key-mask'
import { ByoKeyError } from './byo-key-store'
import {
  isValidKeyFormat,
  maskKeySuffix,
} from './byo-key-internal'

describe('maskApiKey (micro-2 AC1)', () => {
  it('AC1 long key: stars only plus the last 4 characters', () => {
    const masked = maskApiKey('sk-abcdef1234567890abcdef1234567890')
    expect(masked.startsWith('****')).toBe(true)
    expect(masked.endsWith('7890')).toBe(true)
    expect(masked).not.toContain('sk-abcdef')
    expect(masked.length).toBeLessThanOrEqual(8)
  })

  it('AC1 short key is fully masked without a suffix', () => {
    expect(maskApiKey('short')).toBe('****')
    expect(maskApiKey('')).toBe('****')
    expect(maskApiKey('12345678')).toBe('****')
  })

  it('AC1 non-strings are fully masked', () => {
    expect(maskApiKey(undefined)).toBe('****')
    expect(maskApiKey(null)).toBe('****')
    expect(maskApiKey(42)).toBe('****')
  })
})

describe('apiKeyError (micro-2 AC1/AC3)', () => {
  it('the generic error message does not contain a key fragment', () => {
    const message = apiKeyError('invalid-format')
    expect(message).not.toContain('SECRET')
    expect(message).not.toContain('sk-')
    expect(message).toContain('invalid-format')
  })
})

describe('format validation (micro-2 AC3)', () => {
  it('a valid key passes', () => {
    expect(isValidKeyFormat('abcdefgh')).toBe(true)
    expect(isValidKeyFormat('sk-proj-abc123DEF')).toBe(true)
  })

  it('an invalid key is rejected: too short', () => {
    expect(isValidKeyFormat('abc')).toBe(false)
    expect(isValidKeyFormat('')).toBe(false)
  })

  it('an invalid key is rejected: whitespace anywhere', () => {
    expect(isValidKeyFormat('abc defgh')).toBe(false)
    expect(isValidKeyFormat(' abcdefgh')).toBe(false)
    expect(isValidKeyFormat('abcdefgh ')).toBe(false)
    expect(isValidKeyFormat('abc\tdefg')).toBe(false)
  })

  it('an invalid key is rejected: non-string', () => {
    expect(isValidKeyFormat(null)).toBe(false)
    expect(isValidKeyFormat(123)).toBe(false)
    expect(isValidKeyFormat(undefined)).toBe(false)
  })

  it('ByoKeyError has a generic message without the key content', () => {
    const err = new ByoKeyError('BYO_KEY_INVALID_FORMAT', 'invalid-format')
    expect(err.message).not.toContain('secret-key-abc')
    expect(err.code).toBe('BYO_KEY_INVALID_FORMAT')
    expect(err.name).toBe('ByoKeyError')
  })
})

describe('maskKeySuffix helper internal (micro-2 AC1)', () => {
  it('controlled suffix: at most the last 4 characters', () => {
    expect(maskKeySuffix('abcdefghijkl')).toBe('****ijkl')
    expect(maskKeySuffix('abc')).toBe('****')
  })
})
