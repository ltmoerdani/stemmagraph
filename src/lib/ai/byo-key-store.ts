/**
 * Encrypted BYO (Bring Your Own Key) API key storage (STG v420
 * Pillar 5, micro-2, AC2).
 *
 * BYO CONTRACT: the API key belongs to the user, self-host flow. There
 * is NO telemetry and NO data ever sent off the device: this module
 * only touches local IndexedDB, with no fetch/XHR/WebSocket at all.
 *
 * Architecture: a SEPARATE IndexedDB database named `stemmagraph-byo-key`
 * (not the app database) with two object stores:
 *
 * - `wrap-keys`: a non-extractable AES-GCM 256 CryptoKey serving as the
 *   wrapping key. Non-extractable means the raw key cannot be exported
 *   again from storage; it is only used through WebCrypto operations.
 * - `secrets`: a record { slot, ivB64, ctB64, updatedAt }, AES-GCM
 *   ciphertext of the raw API key with a random 12-byte IV per encryption.
 *
 * Every failure is thrown as a ByoKeyError carrying apiKeyError()
 * messages from byo-key-mask.ts, without any key fragment, matching
 * the AC1 masking contract.
 */

import { apiKeyError } from './byo-key-mask';

/** Separate IndexedDB database dedicated to BYO API keys. */
const DB_NAME = 'stemmagraph-byo-key';

/** Database schema version. */
const DB_VERSION = 1;

/** Object store for the non-extractable AES-GCM 256 wrapping CryptoKey. */
const STORE_WRAP_KEYS = 'wrap-keys';

/** Object store for encrypted records {slot, ivB64, ctB64, updatedAt}. */
const STORE_SECRETS = 'secrets';

/** slot field keyPath on the secrets object store. */
const SECRET_KEY_PATH = 'slot';

/** Name of the single wrapping key record in the wrap-keys store. */
const WRAP_KEY_ID = 'wrap-key-v1';

/** AES-GCM IV length, 12 bytes. */
const IV_BYTES = 12;

/** Error code: decryption failed (corrupt ciphertext or a different wrapping key). */
export const CODE_DECRYPT_FAILED = 'BYO_KEY_DECRYPT_FAILED';

/** Error code: IndexedDB or WebCrypto is unavailable in the environment. */
export const CODE_UNAVAILABLE = 'BYO_KEY_UNAVAILABLE';

/**
 * Encrypted record for a single API key slot in the secrets store. No
 * field holds the raw key, only the IV and the base64 ciphertext.
 */
export interface SecretRecord {
  /** Slot name owning the record, e.g. 'openai'. */
  slot: string;
  /** 12-byte IV produced by encryption, base64. */
  ivB64: string;
  /** AES-GCM ciphertext of the raw API key, base64. */
  ctB64: string;
  /** Epoch ms when the record was last written. */
  updatedAt: number;
}

/**
 * BYO key specific error. The message is always built through apiKeyError()
 * from byo-key-mask.ts so it is guaranteed free of API key fragments.
 */
export class ByoKeyError extends Error {
  /** Cause code: BYO_KEY_DECRYPT_FAILED or BYO_KEY_UNAVAILABLE. */
  readonly code: string;

  /**
   * @param code standardized cause code.
   * @param reason short reason without sensitive data, forwarded to apiKeyError.
   */
  constructor(code: string, reason: string) {
    super(apiKeyError(reason));
    this.name = 'ByoKeyError';
    this.code = code;
  }
}

/**
 * Environment guard: IndexedDB must exist. In the node test environment
 * without a stub, typeof indexedDB is undefined so it is rejected immediately.
 */
function ensureIndexedDbAvailable(): void {
  if (typeof indexedDB === 'undefined') {
    throw new ByoKeyError(CODE_UNAVAILABLE, 'local storage not available');
  }
}

/**
 * Environment guard: WebCrypto subtle must exist because encryption
 * relies entirely on globalThis.crypto.subtle.
 */
function ensureWebCryptoAvailable(): void {
  if (!globalThis.crypto?.subtle) {
    throw new ByoKeyError(CODE_UNAVAILABLE, 'WebCrypto not available');
  }
}

/**
 * Wrap an IDBRequest into a promise: resolve on onsuccess, reject on
 * onerror. Every IDB request in this module goes through this helper
 * so no bare callbacks are scattered around.
 */
function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Wait for an IDB transaction to finish: resolve on oncomplete, reject on
 * both onerror and onabort. Every new write counts as successful only after
 * oncomplete, not merely after the last request is queued.
 */
function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () =>
      reject(
        transaction.error ??
          new ByoKeyError(CODE_UNAVAILABLE, 'transaction aborted'),
      );
  });
}

/**
 * Open the IndexedDB database and make sure the two-object-store schema
 * is created through onupgradeneeded (once on a new version).
 */
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const openRequest = indexedDB.open(DB_NAME, DB_VERSION);
    openRequest.onupgradeneeded = () => {
      const db = openRequest.result;
      if (!db.objectStoreNames.contains(STORE_WRAP_KEYS)) {
        db.createObjectStore(STORE_WRAP_KEYS);
      }
      if (!db.objectStoreNames.contains(STORE_SECRETS)) {
        db.createObjectStore(STORE_SECRETS, { keyPath: SECRET_KEY_PATH });
      }
    };
    openRequest.onsuccess = () => resolve(openRequest.result);
    openRequest.onerror = () => reject(openRequest.error);
    openRequest.onblocked = () =>
      reject(new ByoKeyError(CODE_UNAVAILABLE, 'database blocked by another tab'));
  });
}

/**
 * Get the non-extractable AES-GCM 256 wrapping CryptoKey from the
 * wrap-keys store. If none exists yet (first-run path), generate one
 * with extractable false and then store it. A re-check inside the write
 * transaction dampens the race of two tabs opening the database together.
 */
async function getOrCreateWrapKey(db: IDBDatabase): Promise<CryptoKey> {
  const readTx = db.transaction(STORE_WRAP_KEYS, 'readonly');
  const existing = await requestToPromise(
    readTx.objectStore(STORE_WRAP_KEYS).get(WRAP_KEY_ID),
  );
  if (existing) {
    return existing as CryptoKey;
  }
  ensureWebCryptoAvailable();
  const generated = await globalThis.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  const writeTx = db.transaction(STORE_WRAP_KEYS, 'readwrite');
  const writeStore = writeTx.objectStore(STORE_WRAP_KEYS);
  const recheck = await requestToPromise(writeStore.get(WRAP_KEY_ID));
  if (recheck) {
    return recheck as CryptoKey;
  }
  writeStore.put(generated, WRAP_KEY_ID);
  await transactionDone(writeTx);
  return generated;
}

/**
 * Convert bytes (ArrayBuffer or Uint8Array) to base64. Manual
 * implementation without Buffer so it is identical in the browser and
 * in node tests.
 */
export function toB64(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < view.length; i += 1) {
    binary += String.fromCharCode(view[i]);
  }
  return btoa(binary);
}

/**
 * Convert base64 back to Uint8Array. Manual implementation without
 * Buffer, the round-trip pair of toB64.
 */
export function fromB64(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Encrypt a raw API key using the AES-GCM wrapping key. A fresh random
 * 12-byte IV is generated on every call via getRandomValues, so two
 * encryptions of the same key produce different ciphertexts.
 *
 * @param slot name of the slot owning the key.
 * @param rawKey raw API key, used only as encryption input.
 * @param wrapKey non-extractable AES-GCM CryptoKey.
 * @returns A SecretRecord ready to be written to the secrets store.
 */
export async function encryptWithKey(
  slot: string,
  rawKey: string,
  wrapKey: CryptoKey,
): Promise<SecretRecord> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const encoded = new TextEncoder().encode(rawKey);
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    wrapKey,
    encoded,
  );
  return {
    slot,
    ivB64: toB64(iv),
    ctB64: toB64(ct),
    updatedAt: Date.now(),
  };
}

/**
 * Decrypt a SecretRecord back into the raw API key.
 * A GCM auth failure (corrupt ciphertext, tampered record, or a
 * mismatched wrapping key) is thrown as a ByoKeyError coded
 * BYO_KEY_DECRYPT_FAILED without binary detail or key fragments.
 *
 * @param record encrypted record from the secrets store.
 * @param wrapKey the AES-GCM CryptoKey that wrapped the record.
 * @returns The raw API key.
 */
export async function decryptWithKey(
  record: SecretRecord,
  wrapKey: CryptoKey,
): Promise<string> {
  try {
    const iv = fromB64(record.ivB64);
    const ct = fromB64(record.ctB64);
    // WebCrypto BufferSource requires an ArrayBuffer-backed view; the
    // fromB64 result may be typed Uint8Array<ArrayBufferLike> so it is copied
    // into an explicit ArrayBuffer (small size, once per operation).
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(iv) },
      wrapKey,
      new Uint8Array(ct),
    );
    return new TextDecoder().decode(plain);
  } catch {
    throw new ByoKeyError(CODE_DECRYPT_FAILED, 'decryption failed');
  }
}

/**
 * Save a raw API key into a slot, overwriting any previous content. Flow:
 * environment guard, open db, get or create the wrapping key, encrypt
 * with a fresh random IV, write the record, wait for transaction oncomplete.
 */
export async function saveApiKey(slot: string, rawKey: string): Promise<void> {
  ensureIndexedDbAvailable();
  ensureWebCryptoAvailable();
  const db = await openDatabase();
  try {
    const wrapKey = await getOrCreateWrapKey(db);
    const record = await encryptWithKey(slot, rawKey, wrapKey);
    const tx = db.transaction(STORE_SECRETS, 'readwrite');
    tx.objectStore(STORE_SECRETS).put(record);
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

/**
 * Load and decrypt the API key from a slot. Returns null when the record
 * does not exist. A decryption failure throws a ByoKeyError coded
 * BYO_KEY_DECRYPT_FAILED.
 */
export async function loadApiKey(slot: string): Promise<string | null> {
  ensureIndexedDbAvailable();
  ensureWebCryptoAvailable();
  const db = await openDatabase();
  try {
    const wrapKey = await getOrCreateWrapKey(db);
    const tx = db.transaction(STORE_SECRETS, 'readonly');
    const got = await requestToPromise(
      tx.objectStore(STORE_SECRETS).get(slot),
    );
    if (!got) {
      return null;
    }
    return await decryptWithKey(got as SecretRecord, wrapKey);
  } finally {
    db.close();
  }
}

/**
 * Delete the record in a slot. Not an error when the record does not
 * exist; success means the slot is empty after transaction oncomplete.
 */
export async function removeApiKey(slot: string): Promise<void> {
  ensureIndexedDbAvailable();
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_SECRETS, 'readwrite');
    tx.objectStore(STORE_SECRETS).delete(slot);
    await transactionDone(tx);
  } finally {
    db.close();
  }
}
