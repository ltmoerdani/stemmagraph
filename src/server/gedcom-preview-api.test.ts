// API tests v417 phase 1 (AC4): route POST /api/v1/trees/:treeId/gedcom/preview.
//
// Mirrors src/server/photo-api.test.ts (v398): prisma is fully mocked via
// vi.hoisted, the real express server listens on an ephemeral port and is
// reached through native fetch. Full AC4 coverage: 401 without auth, 403 for
// a non-owner, 404 for an empty tree, a valid .ged upload (all-NEW plan on an
// empty tree), a valid .gdz upload, a corrupt file 400, and oversize 413.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import jwt from 'jsonwebtoken';
import { zipSync } from 'fflate';

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  familyTree: { findUnique: vi.fn() },
  treeMember: { findUnique: vi.fn() },
  familyMember: { findMany: vi.fn(() => []) },
}));

vi.mock('../../server/db', () => ({ prisma: prismaMock }));

const JWT_SECRET = 'dev-only-insecure-secret-change-me';

function authHeader(userId: string): string {
  return `Bearer ${jwt.sign({ sub: userId }, JWT_SECRET)}`;
}

const USER_1 = { id: 'user-1', email: 'u1@example.test', status: 'active', role: 'member' };
const TREE = { id: 'tree-1' };

let BASE = '';
let serverHandle: import('node:http').Server | undefined;

interface ApiResult {
  status: number;
  body: Record<string, unknown>;
}

async function call(
  method: string,
  path: string,
  init: RequestInit = {},
  withAuth = true,
): Promise<ApiResult> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    ...init,
    headers: {
      ...(withAuth ? { authorization: authHeader('user-1') } : {}),
      ...((init.headers as Record<string, string>) ?? {}),
    },
  });
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    body = { raw: text };
  }
  return { status: res.status, body };
}

/** Tree owner guard: the tree exists and the caller has the owner role (manage_membership passes). */
function mockGuardOwner(): void {
  prismaMock.user.findUnique.mockResolvedValue(USER_1);
  prismaMock.familyTree.findUnique.mockResolvedValue(TREE);
  prismaMock.treeMember.findUnique.mockResolvedValue({
    id: 'tm-1',
    userId: 'user-1',
    treeId: 'tree-1',
    role: 'owner',
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.familyMember.findMany.mockReturnValue([]);
  mockGuardOwner();
});

const GEDCOM_MINIMAL = [
  '0 HEAD',
  '1 GEDC',
  '2 VERS 7.0',
  '1 CHAR',
  '2 FORM UTF-8',
  '0 @I1@ INDI',
  '1 NAME Budi Santoso',
  '0 @I2@ INDI',
  '1 NAME Siti Aminah',
  '1 SEX F',
  '0 TRLR',
].join('\n');

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);

/** Minimal multipart builder per RFC 2045, deterministic for tests. */
function multipartOf(
  fileName: string,
  bytes: Uint8Array,
  fieldName = 'file',
): { body: Buffer; contentType: string } {
  const boundary = 'rakaapiboundary4171';
  const head =
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="${fieldName}"; filename="${fileName}"\r\n` +
    `Content-Type: application/octet-stream\r\n\r\n`;
  const tail = `\r\n--${boundary}--\r\n`;
  const headBytes = enc(head);
  const tailBytes = enc(tail);
  const body = Buffer.alloc(headBytes.length + bytes.length + tailBytes.length);
  body.set(headBytes, 0);
  body.set(bytes, headBytes.length);
  body.set(tailBytes, headBytes.length + bytes.length);
  return { body, contentType: `multipart/form-data; boundary=${boundary}` };
}

function upload(body: Buffer, contentType: string): RequestInit {
  return {
    // Buffer<ArrayBufferLike> does not satisfy BodyInit (it needs a view over
    // a concrete ArrayBuffer); copy into a Uint8Array so the types are honest,
    // same content.
    body: new Uint8Array(body),
    headers: { 'content-type': contentType },
  };
}

beforeAll(async () => {
  const port = 36800 + (process.pid % 600);
  BASE = `http://127.0.0.1:${port}`;
  process.env['API_PORT'] = String(port);
  const proto = (express as unknown as { application: { listen: (...a: unknown[]) => import('node:http').Server } }).application;
  const origListen = proto.listen;
  proto.listen = function (this: unknown, ...a: unknown[]) {
    serverHandle = origListen.apply(this, a);
    return serverHandle;
  } as typeof proto.listen;
  await import('../../server/index');
  const deadline = Date.now() + 8000;
  for (;;) {
    try {
      const probe = await fetch(`${BASE}/api/v1/auth/session`, {
        headers: { authorization: authHeader('user-1') },
      });
      if (probe.status === 401 || probe.ok) break;
    } catch {
      /* not ready */
    }
    if (Date.now() > deadline) throw new Error('server failed to start');
    await new Promise((r) => setTimeout(r, 200));
  }
}, 20000);

afterAll(async () => {
  serverHandle?.close();
});

describe('POST /api/v1/trees/:treeId/gedcom/preview', () => {
  it('401 without Authorization', async () => {
    const { body, contentType } = multipartOf('s.ged', enc(GEDCOM_MINIMAL));
    const r = await call('POST', '/api/v1/trees/tree-1/gedcom/preview', upload(body, contentType), false);
    expect(r.status).toBe(401);
    expect(r.body['code']).toBe('UNAUTHORIZED');
  });

  it('404 for an empty tree', async () => {
    prismaMock.familyTree.findUnique.mockResolvedValue(null);
    const { body, contentType } = multipartOf('s.ged', enc(GEDCOM_MINIMAL));
    const r = await call('POST', '/api/v1/trees/tree-1/gedcom/preview', upload(body, contentType));
    expect(r.status).toBe(404);
    expect(r.body['code']).toBe('NOT_FOUND');
  });

  it('403 non-owner FORBIDDEN_TREE', async () => {
    prismaMock.treeMember.findUnique.mockResolvedValue({
      id: 'tm-1',
      userId: 'user-1',
      treeId: 'tree-1',
      role: 'viewer',
    });
    const { body, contentType } = multipartOf('s.ged', enc(GEDCOM_MINIMAL));
    const r = await call('POST', '/api/v1/trees/tree-1/gedcom/preview', upload(body, contentType));
    expect(r.status).toBe(403);
    expect(r.body['code']).toBe('FORBIDDEN_TREE');
  });

  it('400 when the body is not multipart', async () => {
    const r = await call('POST', '/api/v1/trees/tree-1/gedcom/preview', {
      body: JSON.stringify({}),
      headers: { 'content-type': 'application/json' },
    });
    expect(r.status).toBe(400);
    expect(r.body['code']).toBe('GEDCOM_BAD_REQUEST');
  });

  it('400 without a file part', async () => {
    const boundary = 'rakaapiboundary4171';
    const raw = `--${boundary}\r\nContent-Disposition: form-data; name="catatan"\r\n\r\nhalo\r\n--${boundary}--\r\n`;
    const r = await call(
      'POST',
      '/api/v1/trees/tree-1/gedcom/preview',
      upload(Buffer.from(raw, 'utf8'), `multipart/form-data; boundary=${boundary}`),
    );
    expect(r.status).toBe(400);
    expect(r.body['code']).toBe('GEDCOM_NO_FILE');
  });

  it('400 when the extension is not .ged/.gdz', async () => {
    const { body, contentType } = multipartOf('dokumen.txt', enc(GEDCOM_MINIMAL));
    const r = await call('POST', '/api/v1/trees/tree-1/gedcom/preview', upload(body, contentType));
    expect(r.status).toBe(400);
    expect(r.body['code']).toBe('GEDCOM_BAD_EXTENSION');
  });

  it('413 when the size exceeds 10 MB', async () => {
    const besar = new Uint8Array(10 * 1024 * 1024 + 1);
    const { body, contentType } = multipartOf('besar.ged', besar);
    const r = await call('POST', '/api/v1/trees/tree-1/gedcom/preview', upload(body, contentType));
    expect(r.status).toBe(413);
    expect(r.body['code']).toBe('GEDCOM_TOO_LARGE');
  });

  it('400 when the content is not GEDCOM (no HEAD)', async () => {
    const { body, contentType } = multipartOf('sampah.ged', enc('teks biasa tanpa struktur'));
    const r = await call('POST', '/api/v1/trees/tree-1/gedcom/preview', upload(body, contentType));
    expect(r.status).toBe(400);
    expect(r.body['code']).toBe('GEDCOM_MALFORMED');
  });

  it('400 for a zip archive without a gedcom entry (invalid GEDZIP)', async () => {
    const zip = zipSync({ 'catatan.txt': enc('bukan gedcom') });
    const { body, contentType } = multipartOf('arsip.gdz', zip);
    const r = await call('POST', '/api/v1/trees/tree-1/gedcom/preview', upload(body, contentType));
    expect(r.status).toBe(400);
    expect(r.body['code']).toBe('GEDCOM_INVALID_ARCHIVE');
  });

  it('200 a valid .ged upload on an empty tree: an all-NEW plan with no DB write', async () => {
    const { body, contentType } = multipartOf('silsilah.ged', enc(GEDCOM_MINIMAL));
    const r = await call('POST', '/api/v1/trees/tree-1/gedcom/preview', upload(body, contentType));
    expect(r.status).toBe(200);
    expect(r.body['dryRun']).toBe(true);
    expect(r.body['uploadKind']).toBe('gedcom');
    const summary = r.body['summary'] as Record<string, unknown>;
    expect(summary).toEqual({
      total: 2,
      new: 2,
      matchCandidate: 0,
      skipped: 0,
      // Line 4 (1 CHAR) is not yet in the installed v7 structure table, so
      // the gate reports exactly one unknown_structure reject for this
      // minimal document. The preview is still valid.
      gateRejectCount: 1,
      livingAffected: 2,
    });
    const rejects = r.body['gateRejects'] as Array<Record<string, unknown>>;
    expect(rejects).toHaveLength(1);
    expect(rejects[0]?.['line']).toBe(4);
    expect(rejects[0]?.['reason']).toBe('unknown_structure');
    const plan = r.body['plan'] as Array<Record<string, unknown>>;
    expect(plan).toHaveLength(2);
    expect(plan.every((e) => e['status'] === 'NEW')).toBe(true);
    expect(plan.map((e) => e['newInternalId'])).toEqual(['@M1@', '@M2@']);
    // Dry run: reads only (findMany of existing indexes), no write calls.
    expect(prismaMock.familyMember.findMany).toHaveBeenCalledTimes(1);
  });

  it('200 a valid .gdz upload (a gedzip containing gedcom.ged)', async () => {
    const zip = zipSync({ 'gedcom.ged': enc(GEDCOM_MINIMAL) });
    const { body, contentType } = multipartOf('arsip.gdz', zip);
    const r = await call('POST', '/api/v1/trees/tree-1/gedcom/preview', upload(body, contentType));
    expect(r.status).toBe(200);
    expect(r.body['uploadKind']).toBe('gedzip');
    const summary = r.body['summary'] as Record<string, unknown>;
    expect(summary['total']).toBe(2);
  });

  it('200 gate rejects are reported per line without failing the preview', async () => {
    const rusak = GEDCOM_MINIMAL.replace('1 SEX F', '1 BOGUSTAG X');
    const { body, contentType } = multipartOf('s.ged', enc(rusak));
    const r = await call('POST', '/api/v1/trees/tree-1/gedcom/preview', upload(body, contentType));
    expect(r.status).toBe(200);
    const summary = r.body['summary'] as Record<string, unknown>;
    // Two rejects in parse order: line 4 (CHAR, part of the minimal
    // document) and line 10 (BOGUSTAG replacing SEX). The preview is still 200.
    expect(Number(summary['gateRejectCount'])).toBe(2);
    const rejects = r.body['gateRejects'] as Array<Record<string, unknown>>;
    expect(rejects.map((x) => x['line'])).toEqual([4, 10]);
    expect(rejects[1]?.['reason']).toBe('unknown_structure');
  });
});
