/**
 * BYO API key manager (STG v420 Pillar 5, micro-2, AC3 + AC4).
 *
 * Validation and rotation layer on top of byo-key-store: the key format
 * is validated before saving, invalid keys are rejected with a generic
 * message that does not leak the key contents, and rotation happens at
 * runtime (overwriting the slot) without a page reload.
 *
 * BYO contract: the key belongs to the user, self-host, no telemetry,
 * no key ever sent outside the application.
 */

import {
  apiKeyError,
} from './byo-key-mask'
import {
  ByoKeyError,
  loadApiKey,
  removeApiKey,
  saveApiKey,
} from './byo-key-store'

/** Valid key: a string of at least 8 characters without any whitespace character. */
const MIN_KEY_LENGTH = 8

function isValidKeyFormat(rawKey: unknown): rawKey is string {
  if (typeof rawKey !== 'string') {
    return false
  }
  if (rawKey.length < MIN_KEY_LENGTH) {
    return false
  }
  return !/\s/.test(rawKey)
}

/**
 * Validate then save the API key into the slot.
 *
 * AC3: an invalid key (not a string, too short, contains whitespace)
 * is rejected with a ByoKeyError carrying the generic message from
 * apiKeyError, WITHOUT including the key contents, suffix, or exact
 * length.
 *
 * @throws ByoKeyError when the format is not valid.
 */
export async function setApiKey(slot: string, rawKey: string): Promise<void> {
  if (!isValidKeyFormat(rawKey)) {
    throw new ByoKeyError('BYO_KEY_INVALID_FORMAT', apiKeyError('invalid-format'))
  }
  await saveApiKey(slot, rawKey)
}

/**
 * Read the API key from a slot (runtime decryption), null when empty.
 */
export async function getApiKey(slot: string): Promise<string | null> {
  return loadApiKey(slot)
}

/**
 * Rotate the key: write the new key to the same slot, overwriting the old one.
 *
 * AC4: runs entirely at runtime without a reload or process restart;
 * the old encrypted state is overwritten atomically through IDB put(),
 * so a read after rotation always yields the new key.
 *
 * @throws ByoKeyError when the new key format is not valid.
 */
export async function rotateApiKey(slot: string, newKey: string): Promise<void> {
  await setApiKey(slot, newKey)
}

/**
 * Revoke the key: remove the slot from storage.
 */
export async function revokeApiKey(slot: string): Promise<void> {
  await removeApiKey(slot)
}
