/**
 * Internal export for tests (micro-2 AC3/AC5).
 *
 * Splitting this module keeps byo-key-manager.ts free of
 * pure utilities while letting tests import the validation
 * and masking functions without triggering an IndexedDB connection (node environment).
 */

import { maskApiKey } from './byo-key-mask'

export { maskApiKey }

/** Minimum length so a 4-character suffix may be displayed. */
const MIN_KEY_LENGTH = 8

/**
 * Same as the isValidKeyFormat contract in byo-key-manager.ts:
 * a string of at least 8 characters with no whitespace. Redefined here
 * as a pure test source without touching the IDB path.
 */
export function isValidKeyFormat(rawKey: unknown): rawKey is string {
  if (typeof rawKey !== 'string') {
    return false
  }
  if (rawKey.length < MIN_KEY_LENGTH) {
    return false
  }
  return !/\s/.test(rawKey)
}

/**
 * Masking with a controlled suffix for log cases: a full delegation to
 * maskApiKey so the AC1 contract lives in one place.
 */
export function maskKeySuffix(key: unknown): string {
  return maskApiKey(key)
}
