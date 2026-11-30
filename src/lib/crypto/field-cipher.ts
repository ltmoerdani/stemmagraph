import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from 'node:crypto';

// Structured error codes for field decrypt failures.
export class FieldDecryptError extends Error {
  code:
    | 'FIELD_CIPHER_BAD_FORMAT'
    | 'FIELD_CIPHER_TAG_MISMATCH'
    | 'FIELD_CIPHER_AAD_MISMATCH'
    | 'FIELD_CIPHER_KEY_ID_MISMATCH'
    | 'FIELD_CIPHER_WRONG_DEK_LENGTH';

  constructor(code: FieldDecryptError['code'], message: string) {
    super(message);
    this.name = 'FieldDecryptError';
    this.code = code;
  }
}

export const DEK_LENGTH_BYTES = 32;
export const FIELD_CIPHER_IV_BYTES = 12;

const KEY_ID_PATTERN = /^[A-Za-z0-9_.-]{1,64}$/;

// Envelope format: v1:<keyId>:<iv b64>:<tag b64>:<cipher b64>
export function encryptField(
  keyId: string,
  dek: Uint8Array,
  plaintext: string,
  options?: { aad?: Uint8Array },
): string {
  if (dek.length !== DEK_LENGTH_BYTES) {
    throw new FieldDecryptError(
      'FIELD_CIPHER_WRONG_DEK_LENGTH',
      `DEK must be ${DEK_LENGTH_BYTES} bytes, received ${dek.length} bytes`,
    );
  }
  const iv = randomBytes(FIELD_CIPHER_IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(dek), iv);
  // Optional AAD is set before update and is not part of the envelope; the
  // binding is implicit: the decrypt caller must build an identical AAD.
  if (options?.aad) {
    cipher.setAAD(Buffer.from(options.aad));
  }
  const cipherText = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    'v1',
    keyId,
    iv.toString('base64'),
    tag.toString('base64'),
    cipherText.toString('base64'),
  ].join(':');
}

export function decryptField(
  keyId: string,
  dek: Uint8Array,
  stored: string,
  options?: { onLegacy?: (p: string) => void; aad?: Uint8Array },
): { plaintext: string; legacy: boolean } {
  const segments = stored.split(':');
  // Values stored before the migration are plaintext; hand them to the callback when provided.
  if (segments[0] !== 'v1') {
    if (options?.onLegacy) {
      options.onLegacy(stored);
      return { plaintext: stored, legacy: true };
    }
    throw new FieldDecryptError(
      'FIELD_CIPHER_BAD_FORMAT',
      'Unknown envelope and no legacy handler',
    );
  }
  if (segments.length !== 5) {
    throw new FieldDecryptError(
      'FIELD_CIPHER_BAD_FORMAT',
      'v1 envelope must have exactly 5 segments',
    );
  }
  const [, storedKeyId, ivB64, tagB64, cipherB64] = segments;
  if (!KEY_ID_PATTERN.test(storedKeyId)) {
    throw new FieldDecryptError(
      'FIELD_CIPHER_BAD_FORMAT',
      'keyId in the envelope is invalid',
    );
  }
  if (storedKeyId !== keyId) {
    throw new FieldDecryptError(
      'FIELD_CIPHER_KEY_ID_MISMATCH',
      `envelope keyId ${storedKeyId} does not match ${keyId}`,
    );
  }
  if (dek.length !== DEK_LENGTH_BYTES) {
    throw new FieldDecryptError(
      'FIELD_CIPHER_WRONG_DEK_LENGTH',
      `DEK must be ${DEK_LENGTH_BYTES} bytes, received ${dek.length} bytes`,
    );
  }
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const cipherText = Buffer.from(cipherB64, 'base64');
  if (iv.length !== FIELD_CIPHER_IV_BYTES) {
    throw new FieldDecryptError(
      'FIELD_CIPHER_BAD_FORMAT',
      `IV must be ${FIELD_CIPHER_IV_BYTES} bytes`,
    );
  }
  if (tag.length !== 16) {
    throw new FieldDecryptError(
      'FIELD_CIPHER_BAD_FORMAT',
      'Auth tag must be 16 bytes',
    );
  }
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(dek), iv);
  decipher.setAuthTag(tag);
  if (options?.aad) {
    decipher.setAAD(Buffer.from(options.aad));
  }
  try {
    const plaintext = Buffer.concat([
      decipher.update(cipherText),
      decipher.final(),
    ]);
    return { plaintext: plaintext.toString('utf8'), legacy: false };
  } catch {
    // With AAD set, a final() failure means the GCM integrity check failed.
    // GCM cannot separate the cause: the AAD and the ciphertext are both
    // covered by a single auth tag, so both are suspect.
    // Without AAD, the previous behavior is kept as TAG_MISMATCH.
    if (options?.aad) {
      throw new FieldDecryptError(
        'FIELD_CIPHER_AAD_MISMATCH',
        'GCM integrity check failed: AAD or ciphertext was likely altered',
      );
    }
    throw new FieldDecryptError(
      'FIELD_CIPHER_TAG_MISMATCH',
      'Auth tag verification failed',
    );
  }
}
