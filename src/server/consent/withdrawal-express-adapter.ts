/**
 * Express adapter untuk withdrawal routes (S-115-ii-b-a).
 * Tugasnya satu: memetakan Express req/res ke WithdrawalRouteContext,
 * lalu mendelegasikan seluruh logika ke registerWithdrawalRoutes.
 * Prisma di-inject lewat parameter, tidak ada koneksi baru di sini.
 */

import type { Request, RequestHandler, Response } from 'express';
import { resolveDekForKeyId, resolveDekOrNull, resolveTreeIdForMember, listMemberEventRows, encryptEventForWrite, type ErasureCryptoPrismaClient } from './erasure-crypto-wiring';
import {
  registerWithdrawalRoutes,
  type WithdrawalRouteHandler,
  type WithdrawalRouteResult,
  type WithdrawalRouter,
  type WithdrawalRouterDeps,
} from '../../lib/consent/withdrawal-router';
import type { WithdrawalEvent, WithdrawalEventType } from '../../lib/consent/withdrawal-tracking';

/** Path withdrawal yang sama dengan yang dipakai withdrawal-router. */
const WITHDRAWAL_PATH = '/api/v1/members/:memberId/withdrawal';

/**
 * Host minimal yang dibutuhkan: aplikasi Express atau subrouter.
 * Handler variadic supaya adapter bisa menyisipkan middleware penjaga
 * (autentikasi + otorisasi) sebelum handler route.
 */
export interface WithdrawalExpressHost {
  get(path: string, ...handlers: RequestHandler[]): unknown;
  post(path: string, ...handlers: RequestHandler[]): unknown;
  delete(path: string, ...handlers: RequestHandler[]): unknown;
}

/**
 * Bentuk prisma minimal untuk ledger Event. Struktural, jadi client
 * prisma apa pun yang punya event.findMany dan event.create diterima.
 * `familyMember` WAJIB (bukan opsional): resolveTreeIdForMember selalu
 * memanggil findUnique, jadi klien tanpa familyMember akan gagal saat
 * runtime. Sebelumnya kolom ini opsional dan menghasilkan type error
 * struktural pada dua pemanggilan resolveTreeIdForMember.
 */
export interface WithdrawalPrismaClient {
  familyMember: ErasureCryptoPrismaClient['familyMember'];
  event: {
    findMany(args: {
      where: {
        type: { in: string[] };
      };
      orderBy: { createdAt: 'asc' };
    }): Promise<Array<{ type: string; payloadJson: string }>>;
    create(args: {
      data: {
        type: string;
        payloadJson: string;
        actorUserId?: string | null;
        familyTreeId?: string | null;
      };
    }): Promise<unknown>;
  };
}

/** Parameter adapter: host Express plus client prisma yang sudah tersambung. */
export interface WithdrawalExpressAdapterOptions {
  app: WithdrawalExpressHost;
  prisma: WithdrawalPrismaClient;
  /**
   * Middleware yang dijalankan sebelum handler route (urutan dijaga).
   * Route withdrawal membuka status kepatuhan level member, jadi pemanggil
   * WAJIB mengisi requireAuth + otorisasi per-member (pemilik tree atau
   * subjek data itu sendiri). Opsional hanya untuk harness uji lama.
   */
  authorize?: RequestHandler[];
}

interface WithdrawalExpressRequest extends Request {
  params: { memberId?: string } & Request['params'];
  /** Diisi requireAuth server; `user` dipertahankan untuk harness uji lama. */
  userId?: string;
  user?: { id?: string };
}

const WITHDRAWAL_EVENT_TYPES = ['request', 'extend', 'refuse', 'resolve'];

/** Petakan hasil router ke respons HTTP: payload untuk 200/201, sisanya kode pesan. */
function sendResult(res: Response, result: WithdrawalRouteResult): void {
  if (result.code === 'get' || result.code === 'write') {
    res.status(result.status).json(result.payload);
    return;
  }
  res.status(result.status).json({ code: result.code, message: result.message });
}

/** Bungkus handler router menjadi RequestHandler Express. */
function toRequestHandler(handler: WithdrawalRouteHandler): RequestHandler {
  return (req, res) => {
    const withdrawalReq = req as WithdrawalExpressRequest;
    const ctx = {
      memberId: String(withdrawalReq.params.memberId ?? ''),
      // requireAuth mengisi req.userId; `user` hanya jalur lama.
      userId: String(withdrawalReq.userId ?? withdrawalReq.user?.id ?? ''),
      body: withdrawalReq.body,
    };
    handler(ctx)
      .then((result) => sendResult(res, result))
      .catch(() => {
        res.status(500).json({ code: 'internal', message: 'kegagalan internal' });
      });
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Normalisasi aktor: string kosong (ctx.userId default saat requireAuth tidak
 * terpasang) tidak boleh masuk kolom FK actorUserId, jadi dipetakan ke null.
 */
function normalizeActorUserId(actorUserId: string | undefined): string | null {
  if (typeof actorUserId !== 'string') return null;
  const trimmed = actorUserId.trim();
  return trimmed === '' ? null : trimmed;
}

/**
 * Urai payloadJson ledger menjadi WithdrawalEvent. memberId disimpan
 * di dalam payload untuk filter contains, lalu dicopot saat dibaca.
 */
function parseLedgerEvent(type: string, payloadJson: string): WithdrawalEvent {
  const parsed: unknown = JSON.parse(payloadJson);
  if (!isRecord(parsed)) {
    throw new Error('payloadJson ledger withdrawal bukan objek');
  }
  const rest = parsed as Omit<Record<string, string>, "memberId">;
  return {
    type: type as WithdrawalEventType,
    at: String(rest.at ?? ''),
    ...(rest.dueAt === undefined ? {} : { dueAt: String(rest.dueAt) }),
    ...(rest.reason === undefined ? {} : { reason: String(rest.reason) }),
    ...(rest.complaintInfo === undefined ? {} : { complaintInfo: String(rest.complaintInfo) }),
  };
}

/**
 * Pasang tiga route withdrawal pada aplikasi Express. Router entri
 * tetap registerWithdrawalRoutes; adapter hanya menyediakan jembatan
 * req/res dan deps ledger berbasis prisma yang di-inject.
 */
export function createWithdrawalExpressAdapter(options: WithdrawalExpressAdapterOptions): void {
  const { app, prisma } = options;

  const deps: WithdrawalRouterDeps = {
    listEvents: async (memberId) => {
      const rawRows = await prisma.event.findMany({
        where: {
          type: { in: WITHDRAWAL_EVENT_TYPES },
        },
        orderBy: { createdAt: 'asc' },
      });
      const treeId = await resolveTreeIdForMember(prisma, memberId);
      const key = treeId ? resolveDekOrNull(treeId) : null;
      // Sejak v423 slice 3b2: resolver DEK per keyId diteruskan bila treeId
      // tersedia sehingga baris keyId generasi lama tetap terbaca setelah
      // rotasi kunci; bila treeId null, jalur lama dipertahankan.
      return listMemberEventRows(
        rawRows,
        key?.dek ?? null,
        key?.keyId ?? 'legacy',
        memberId,
        treeId ? resolveDekForKeyId(treeId) : undefined,
      ).map((row) => parseLedgerEvent(row.type, row.payloadJson));
    },
    appendEvent: async (memberId, event, actorUserId) => {
      // Enkripsi fail-open terkontrol: bila treeId member tidak ada atau
      // resolve DEK gagal, payload diteruskan plaintext apa adanya; bila
      // treeId tersedia, payloadJson disimpan sebagai envelope terenkripsi.
      const payloadObject = { ...event, memberId };
      let payloadJson = JSON.stringify(payloadObject);
      // treeId dipakai dua kali: DEK enkripsi payload dan kolom
      // familyTreeId di ledger Event agar event terproyeksi ke admin/feed
      // (ADR 0003: event tanpa familyTreeId tidak muncul di proyeksi).
      let treeId: string | null = null;
      try {
        treeId = await resolveTreeIdForMember(prisma, memberId);
      } catch {
        treeId = null;
      }
      if (treeId !== null) {
        try {
          payloadJson = encryptEventForWrite(treeId, payloadObject).stored;
        } catch {
          payloadJson = JSON.stringify(payloadObject);
        }
      }
      // actorUserId diteruskan dari WithdrawalRouteContext.userId supaya
      // ledger withdrawal punya jejak aktor (bukan anonim) untuk audit.
      await prisma.event.create({
        data: {
          type: event.type,
          payloadJson,
          familyTreeId: treeId,
          actorUserId: normalizeActorUserId(actorUserId),
        },
      });
    },
    now: () => new Date().toISOString(),
  };

  // Middleware penjaga (requireAuth + otorisasi per-member) membungkus
  // ketiga route; urutannya dijaga persis seperti yang diberikan.
  const guards: RequestHandler[] = options.authorize ?? [];

  const router: WithdrawalRouter = {
    get: (_path, handler) => app.get(WITHDRAWAL_PATH, ...guards, toRequestHandler(handler)),
    post: (_path, handler) => app.post(WITHDRAWAL_PATH, ...guards, toRequestHandler(handler)),
    delete: (_path, handler) => app.delete(WITHDRAWAL_PATH, ...guards, toRequestHandler(handler)),
  };

  registerWithdrawalRoutes(router, deps);
}
