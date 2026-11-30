import { FieldDecryptError, decryptField, encryptField } from './field-cipher';

// Event payload cipher: pure module, no fs and no env, the DEK is passed as a
// parameter. The envelope follows the field-cipher format:
// v1:<keyId>:<iv b64>:<tag b64>:<cipher b64>, plaintext being a JSON payload.
// Format v2 adds AAD binding: <keyId> and <memberId> are bound through GCM
// AAD, and the envelope stays 5 segments because the AAD is not stored.
// Old values from before the migration are plain JSON with no prefix and are
// passed through as-is with the legacy flag true.

// The column name is bound into the AAD, preventing a payload value from being
// moved to another column.
export const EVENT_PAYLOAD_COLUMN = 'payloadJson';

// Pure AAD builder, RFC 5116 style injective fixed-width: each component is
// prefixed with its utf8 length as 8 big-endian bytes followed by the utf8
// bytes of the component, with no separator. The explicit length makes
// ('k1','m12') and ('k1m','2') produce different AADs even though their naive
// concatenation is identical.
export function buildEventAAD(keyId: string, memberId: string): Buffer {
  const komponen = [keyId, EVENT_PAYLOAD_COLUMN, memberId];
  const bagian = komponen.map((k) => {
    const byte = Buffer.from(k, 'utf8');
    const panjang = Buffer.alloc(8);
    panjang.writeBigUInt64BE(BigInt(byte.length));
    return Buffer.concat([panjang, byte]);
  });
  return Buffer.concat(bagian);
}

// Encrypt an arbitrary payload: stringify then delegate to encryptField.
export function encryptEventPayload(
  dek: Buffer,
  keyId: string,
  payload: unknown,
): string {
  return encryptField(keyId, dek, JSON.stringify(payload));
}

// Encrypt a payload in v2 format: same as v1 plus AAD binding of keyId and
// memberId, so the ciphertext cannot be moved between keys or members.
export function encryptEventPayloadV2(
  dek: Buffer,
  keyId: string,
  memberId: string,
  payload: unknown,
): string {
  const aad = buildEventAAD(keyId, memberId);
  const stored = encryptField(keyId, dek, JSON.stringify(payload), { aad });
  // encryptField always emits the v1 prefix per the field-cipher format; the
  // v2 marker is set at the event layer to flag the mandatory AAD.
  return stored.replace(/^v1:/, 'v2:');
}

// Decrypt a stored event: a v1: or v2: prefix means an encrypted envelope,
// anything else is old JSON passed through as-is (legacy passthrough).
// v1 is decrypted without AAD (backward compatible); v2 requires memberId to
// build the AAD that matches the one used at encryption time.
export function decryptEventPayload(
  dek: Buffer,
  keyId: string,
  stored: string,
  options?: { memberId?: string },
): { payload: unknown; legacy: boolean; version?: 1 | 2 } {
  // Check the prefix before splitting so old JSON is not caught by the envelope rules.
  if (!stored.startsWith('v1:') && !stored.startsWith('v2:')) {
    let payload: unknown;
    try {
      payload = JSON.parse(stored) as unknown;
    } catch {
      throw new Error('Legacy payload is not valid JSON, failed to parse');
    }
    return { payload, legacy: true };
  }
  const segments = stored.split(':');
  if (segments.length !== 5) {
    throw new Error(
      `Event envelope ${segments[0]} must have exactly 5 segments, received ${segments.length}`,
    );
  }
  if (segments[0] === 'v2') {
    const memberId = options?.memberId;
    if (memberId === undefined) {
      throw new FieldDecryptError(
        'FIELD_CIPHER_BAD_FORMAT',
        'v2 envelope needs memberId in options to build the AAD',
      );
    }
    const aad = buildEventAAD(keyId, memberId);
    // decryptField only knows the v1 prefix, so the v2 envelope is normalized
    // first so the envelope path is used; the AAD is still bound via options.
    const v1Stored = ['v1', ...segments.slice(1)].join(':');
    const { plaintext } = decryptField(keyId, dek, v1Stored, { aad });
    return { payload: JSON.parse(plaintext) as unknown, legacy: false, version: 2 };
  }
  const { plaintext } = decryptField(keyId, dek, stored);
  return { payload: JSON.parse(plaintext) as unknown, legacy: false, version: 1 };
}
