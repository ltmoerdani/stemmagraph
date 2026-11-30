import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

// Per-family (tree) DEK storage on disk, wrapped with AES-256-GCM using a KEK
// derived by scrypt from STMG_MASTER_KEY and salt.bin.
// Key files are never logged and there is no hard-coded secret.

const SALT_FILE_NAME = 'salt.bin';
const SALT_LENGTH_BYTES = 32;
const KEK_LENGTH_BYTES = 32;
const DEK_LENGTH_BYTES = 32;
const WRAP_IV_BYTES = 12;
const WRAP_TAG_BYTES = 16;
const KEY_DIR_MODE = 0o700;
const KEY_FILE_MODE = 0o600;
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };
const TREE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

interface WrappedKey {
  iv: string;
  tag: string;
  data: string;
}

interface KeyFileShape {
  wrapped: WrappedKey;
}

// Key directory: STMG_KEY_DIR when set, otherwise .keys-data in the cwd.
function resolveKeyDir(): string {
  const configured = process.env.STMG_KEY_DIR;
  if (configured && configured.trim() !== '') {
    return configured;
  }
  return join(process.cwd(), '.keys-data');
}

// Global 32-byte salt, created once then read back on later runs.
function loadOrCreateSalt(keyDir: string): Buffer {
  const saltPath = join(keyDir, SALT_FILE_NAME);
  if (existsSync(saltPath)) {
    return readFileSync(saltPath);
  }
  const salt = randomBytes(SALT_LENGTH_BYTES);
  writeFileSync(saltPath, salt, { mode: KEY_FILE_MODE });
  chmodSync(saltPath, KEY_FILE_MODE);
  return readFileSync(saltPath);
}

// 32-byte KEK from the master key and salt via scrypt.
function deriveKek(masterKey: string, salt: Buffer): Buffer {
  return scryptSync(masterKey, salt, KEK_LENGTH_BYTES, SCRYPT_PARAMS);
}

// Highest generation already on disk for treeId, 0 when none exists yet.
function findHighestGeneration(keyDir: string, treeId: string): number {
  let highest = 0;
  for (const n of listGenerations(keyDir, treeId)) {
    if (n > highest) highest = n;
  }
  return highest;
}

// Active generation: scan N=1,2,... consecutively until a gap. The highest
// generation on a gap-free chain is the active key that is read back. If k1
// is missing the key was rotated manually to a higher number, so the next key
// is created fresh (see getOrCreateDek).
function findActiveGeneration(keyDir: string, treeId: string): number | null {
  const generations = new Set(listGenerations(keyDir, treeId));
  if (!generations.has(1)) return null;
  let n = 1;
  while (generations.has(n + 1)) n += 1;
  return n;
}

function listGenerations(keyDir: string, treeId: string): number[] {
  let entries: string[];
  try {
    entries = readdirSync(keyDir);
  } catch {
    return [];
  }
  const prefix = `${treeId}.k`;
  const suffix = '.json';
  const generations: number[] = [];
  for (const entry of entries) {
    if (!entry.startsWith(prefix) || !entry.endsWith(suffix)) continue;
    const mid = entry.slice(prefix.length, entry.length - suffix.length);
    if (!/^\d+$/.test(mid)) continue;
    const n = Number.parseInt(mid, 10);
    if (Number.isSafeInteger(n) && n > 0) generations.push(n);
  }
  return generations;
}

function readWrappedDek(
  keyDir: string,
  treeId: string,
  generation: number,
  kek: Buffer,
): Buffer {
  const keyPath = join(keyDir, `${treeId}.k${generation}.json`);
  const parsed = JSON.parse(readFileSync(keyPath, 'utf8')) as KeyFileShape;
  const iv = Buffer.from(parsed.wrapped.iv, 'base64');
  const tag = Buffer.from(parsed.wrapped.tag, 'base64');
  const data = Buffer.from(parsed.wrapped.data, 'base64');
  if (iv.length !== WRAP_IV_BYTES) {
    throw new Error(
      `Wrapped IV for ${treeId} k${generation} must be ${WRAP_IV_BYTES} bytes`,
    );
  }
  if (tag.length !== WRAP_TAG_BYTES) {
    throw new Error(
      `Wrapped auth tag for ${treeId} k${generation} must be ${WRAP_TAG_BYTES} bytes`,
    );
  }
  const decipher = createDecipheriv('aes-256-gcm', kek, iv);
  decipher.setAuthTag(tag);
  const dek = Buffer.concat([decipher.update(data), decipher.final()]);
  if (dek.length !== DEK_LENGTH_BYTES) {
    throw new Error(
      `Unwrapped DEK for ${treeId} k${generation} is ${dek.length} bytes, must be ${DEK_LENGTH_BYTES} bytes`,
    );
  }
  return dek;
}

function writeWrappedDek(
  keyDir: string,
  treeId: string,
  generation: number,
  dek: Buffer,
  kek: Buffer,
): void {
  const iv = randomBytes(WRAP_IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', kek, iv);
  const data = Buffer.concat([cipher.update(dek), cipher.final()]);
  const tag = cipher.getAuthTag();
  const payload = JSON.stringify({
    wrapped: {
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      data: data.toString('base64'),
    },
  } satisfies KeyFileShape);
  const keyPath = join(keyDir, `${treeId}.k${generation}.json`);
  writeFileSync(keyPath, payload, { mode: KEY_FILE_MODE });
  chmodSync(keyPath, KEY_FILE_MODE);
}

// Return the active DEK for treeId: unwrap the highest generation when one
// exists, otherwise create a new generation k1 (or the highest k plus one).
export function getOrCreateDek(treeId: string): { dek: Buffer; keyId: string } {
  if (!TREE_ID_PATTERN.test(treeId)) {
    throw new Error(
      `invalid treeId: letters, digits, underscore and hyphen only, length 1 to 64: ${treeId}`,
    );
  }
  const masterKey = process.env.STMG_MASTER_KEY;
  if (!masterKey || masterKey.trim() === '') {
    throw new Error('STMG_MASTER_KEY must be set');
  }
  const keyDir = resolveKeyDir();
  mkdirSync(keyDir, { recursive: true, mode: KEY_DIR_MODE });
  const salt = loadOrCreateSalt(keyDir);
  const kek = deriveKek(masterKey, salt);

  const active = findActiveGeneration(keyDir, treeId);
  if (active !== null) {
    return {
      dek: readWrappedDek(keyDir, treeId, active, kek),
      keyId: `k${active}`,
    };
  }

  const dek = randomBytes(DEK_LENGTH_BYTES);
  const nextGeneration = findHighestGeneration(keyDir, treeId) + 1;
  writeWrappedDek(keyDir, treeId, nextGeneration, dek, kek);
  return { dek, keyId: `k${nextGeneration}` };
}

// Rotate the DEK for treeId: write a new generation findHighestGeneration + 1
// without deleting old generations, so old events stay readable through
// getDekByKeyId. Rotation means a new generation; replacing STMG_MASTER_KEY
// (KEK re-wrap) is enough to re-wrap the key files without touching the data.
// The encryption operation limit per key per NIST SP 800-38D is 2^32, so
// routine rotation keeps usage below that limit.
export function rotateDek(treeId: string): { dek: Buffer; keyId: string } {
  if (!TREE_ID_PATTERN.test(treeId)) {
    throw new Error(
      `invalid treeId: letters, digits, underscore and hyphen only, length 1 to 64: ${treeId}`,
    );
  }
  const masterKey = process.env.STMG_MASTER_KEY;
  if (!masterKey || masterKey.trim() === '') {
    throw new Error('STMG_MASTER_KEY must be set');
  }
  const keyDir = resolveKeyDir();
  mkdirSync(keyDir, { recursive: true, mode: KEY_DIR_MODE });
  const salt = loadOrCreateSalt(keyDir);
  const kek = deriveKek(masterKey, salt);
  const dek = randomBytes(DEK_LENGTH_BYTES);
  const nextGeneration = findHighestGeneration(keyDir, treeId) + 1;
  writeWrappedDek(keyDir, treeId, nextGeneration, dek, kek);
  return { dek, keyId: `k${nextGeneration}` };
}

// Fetch a specific DEK by keyId formatted as k<n>, n a positive integer.
// Reads the generation-n file then unwraps it with the KEK. Returns null
// without throwing when STMG_MASTER_KEY is empty, the treeId is invalid, the
// keyId is malformed, the generation file is missing, or unwrapping fails
// (corrupt key or different KEK).
export function getDekByKeyId(treeId: string, keyId: string): Buffer | null {
  if (!TREE_ID_PATTERN.test(treeId)) {
    return null;
  }
  if (!/^k\d+$/.test(keyId)) {
    return null;
  }
  const generation = Number.parseInt(keyId.slice(1), 10);
  if (!Number.isSafeInteger(generation) || generation <= 0) {
    return null;
  }
  const masterKey = process.env.STMG_MASTER_KEY;
  if (!masterKey || masterKey.trim() === '') {
    return null;
  }
  const keyDir = resolveKeyDir();
  const saltPath = join(keyDir, SALT_FILE_NAME);
  if (!existsSync(saltPath)) {
    return null;
  }
  let kek: Buffer;
  try {
    kek = deriveKek(masterKey, readFileSync(saltPath));
  } catch {
    return null;
  }
  try {
    return readWrappedDek(keyDir, treeId, generation, kek);
  } catch {
    return null;
  }
}

// List keyIds for treeId, ordered by ascending generation.
export function listKeyIds(treeId: string): string[] {
  if (!TREE_ID_PATTERN.test(treeId)) {
    throw new Error(
      `invalid treeId: letters, digits, underscore and hyphen only, length 1 to 64: ${treeId}`,
    );
  }
  const generations = listGenerations(resolveKeyDir(), treeId);
  generations.sort((a, b) => a - b);
  return generations.map((n) => `k${n}`);
}
