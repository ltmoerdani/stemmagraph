import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEK_LENGTH_BYTES,
  FieldDecryptError,
  decryptField,
  encryptField,
} from './field-cipher';

const KEY_ID = 'dek-2026-10';
const dek = (): Uint8Array => new Uint8Array(randomBytes(DEK_LENGTH_BYTES));

describe('field-cipher', () => {
  it('(a) encrypt-then-decrypt roundtrip yields the original plaintext and legacy false', () => {
    const kunci = dek();
    const stored = encryptField(KEY_ID, kunci, 'teks rahasia: v1');
    const hasil = decryptField(KEY_ID, kunci, stored);
    expect(hasil.plaintext).toBe('teks rahasia: v1');
    expect(hasil.legacy).toBe(false);
    expect(stored.split(':')).toHaveLength(5);
  });

  it('(b) tampering one character in the tag segment is rejected with FieldDecryptError', () => {
    const kunci = dek();
    const stored = encryptField(KEY_ID, kunci, 'integritas');
    const [v, kid, iv, tag, cipher] = stored.split(':');
    const tagTamper = (tag[0] === 'A' ? 'B' : 'A') + tag.slice(1);
    const rusak = [v, kid, iv, tagTamper, cipher].join(':');
    expect(() => decryptField(KEY_ID, kunci, rusak)).toThrow(FieldDecryptError);
    try {
      decryptField(KEY_ID, kunci, rusak);
    } catch (e) {
      expect((e as FieldDecryptError).code).toBe('FIELD_CIPHER_TAG_MISMATCH');
    }
  });

  it('(c) a DEK other than 32 bytes is rejected on encrypt', () => {
    const kunciPendek = new Uint8Array(randomBytes(16));
    expect(() => encryptField(KEY_ID, kunciPendek, 'x')).toThrow(
      FieldDecryptError,
    );
  });

  it('(d) a 31-byte DEK is rejected with WRONG_DEK_LENGTH', () => {
    const kunci = new Uint8Array(randomBytes(31));
    try {
      encryptField(KEY_ID, kunci, 'x');
      expect.unreachable('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(FieldDecryptError);
      expect((e as FieldDecryptError).code).toBe(
        'FIELD_CIPHER_WRONG_DEK_LENGTH',
      );
    }
  });

  it('(e) legacy passthrough via onLegacy, legacy flag true', () => {
    const kunci = dek();
    const legacy = 'nilai lama tanpa envelope';
    let diterima = '';
    const hasil = decryptField(KEY_ID, kunci, legacy, {
      onLegacy: (p) => {
        diterima = p;
      },
    });
    expect(diterima).toBe(legacy);
    expect(hasil).toEqual({ plaintext: legacy, legacy: true });
  });

  it('(f) legacy without a handler is rejected with BAD_FORMAT', () => {
    const kunci = dek();
    expect(() => decryptField(KEY_ID, kunci, 'nilai lama')).toThrow(
      FieldDecryptError,
    );
  });

  it('(g) legacy passthrough rewrite: decrypt, encrypt the result, decrypt back', () => {
    const kunci = dek();
    const legacy = 'data migrasi 2025';
    const { plaintext, legacy: isLegacy } = decryptField(KEY_ID, kunci, legacy, {
      onLegacy: () => {},
    });
    expect(isLegacy).toBe(true);
    const stored = encryptField(KEY_ID, kunci, plaintext);
    const hasil = decryptField(KEY_ID, kunci, stored);
    expect(hasil.plaintext).toBe(legacy);
    expect(hasil.legacy).toBe(false);
  });

  it('(h) a keyId containing a colon or empty is rejected', () => {
    const kunci = dek();
    const tag = Buffer.from(randomBytes(16)).toString('base64');
    const iv = Buffer.from(randomBytes(12)).toString('base64');
    const cipher = Buffer.from('abc').toString('base64');
    const denganTitikDua = ['v1', 'a:b', iv, tag, cipher, cipher].join(':');
    expect(() => decryptField('a:b', kunci, denganTitikDua)).toThrow(
      FieldDecryptError,
    );
    const kosong = ['v1', '', iv, tag, cipher].join(':');
    try {
      decryptField('', kunci, kosong);
      expect.unreachable('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(FieldDecryptError);
      expect((e as FieldDecryptError).code).toBe('FIELD_CIPHER_BAD_FORMAT');
    }
  });

  it('(i) roundtrip with aad: encrypt and decrypt with the same aad succeed', () => {
    const kunci = dek();
    const aad = Buffer.from('binding:member:42', 'utf8');
    const stored = encryptField(KEY_ID, kunci, 'data terikat', { aad });
    const hasil = decryptField(KEY_ID, kunci, stored, { aad });
    expect(hasil.plaintext).toBe('data terikat');
    expect(hasil.legacy).toBe(false);
  });

  it('(j) a different aad on decrypt is rejected with AAD_MISMATCH, and without aad it stays TAG_MISMATCH', () => {
    const kunci = dek();
    const aad = Buffer.from('binding:member:42', 'utf8');
    const stored = encryptField(KEY_ID, kunci, 'data terikat', { aad });
    const aadBeda = Buffer.from('binding:member:43', 'utf8');
    try {
      decryptField(KEY_ID, kunci, stored, { aad: aadBeda });
      expect.unreachable('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(FieldDecryptError);
      expect((e as FieldDecryptError).code).toBe('FIELD_CIPHER_AAD_MISMATCH');
    }
    // Without options.aad the old behavior applies: a tag tamper stays TAG_MISMATCH.
    const [v, kid, iv, tag, cipher] = stored.split(':');
    const tagTamper = (tag[0] === 'A' ? 'B' : 'A') + tag.slice(1);
    const rusak = [v, kid, iv, tagTamper, cipher].join(':');
    try {
      decryptField(KEY_ID, kunci, rusak);
      expect.unreachable('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(FieldDecryptError);
      expect((e as FieldDecryptError).code).toBe('FIELD_CIPHER_TAG_MISMATCH');
    }
  });

  it('(k) pure core guard: module without fs, path, process.env', () => {
    const isi = readFileSync(
      join(process.cwd(), 'src/lib/crypto/field-cipher.ts'),
      'utf8',
    );
    expect(isi).not.toContain("from 'fs'");
    expect(isi).not.toContain("from 'path'");
    expect(isi).not.toContain('process.env');
  });
});
