// Backend API server for Stemmagraph: Family Tree Platform
// Stack: Express 5 + Prisma ORM + SQLite + JWT auth + bcryptjs
// Run: npx tsx server/index.ts

import express from 'express';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { ChangeProposal, FamilyTree, FamilyMember, FamilyRelationship, User, Notification, Event, Invitation, TreeMember } from '../generated/prisma/client';
// Prisma is needed as a VALUE (Prisma.DbNull for Json columns) beside the
// type namespace (Prisma.InputJsonValue), so it is imported separately.
import { Prisma } from '../generated/prisma/client';
import { prisma } from './db';
import {
  bootstrapAccountState,
  canTransition,
  reviewDisableAction,
  type AccountRole,
  type AccountStatus,
} from '../src/lib/account-states';
import {
  buildAccountActivatedEvent,
  buildAccountDisabledEvent,
  buildAccountEnabledEvent,
  buildAccountPendingCreatedEvent,
  buildChangeAcceptedEvent,
  buildChangeProposedEvent,
  buildChangeRejectedEvent,
  buildInvitationCreatedEvent,
  buildInvitationRevokedEvent,
  buildInvitationUsedEvent,
  isEventType,
  projectAccountActivatedNotification,
  projectChangeNotifications,
  projectPendingCreatedNotifications,
} from '../src/lib/events';
import { safeEmitConsentEvent, type ConsentEventSink } from '../src/lib/events/consent-wiring';
import {
  buildInvitationContext,
  canPerformTreeAction,
  computeExpiresAt,
  initialMaxUses,
  invitationFailureCode,
  invitationState,
  isInvitationType,
  isTreeRole,
  isValidGrantedRole,
  maskInvitationToken,
  remainingUses,
  reviewTreeMembershipChange,
  type InvitationType,
  type TreeAction,
  type TreeRole,
} from '../src/lib/invitations';
import { generateInvitationToken } from '../src/lib/invitations/token';
import {
  isIdempotentNoOpRevoke,
  parseConsentBody,
  replayConsentState,
  targetPrivacyStatus,
} from '../src/lib/consent/dispatch';
import { applyRecord, createRecord, ConsentLedgerError, type ConsentRecord } from '../src/lib/consent/record';
import { exportAuditCsv, reconstructAuditLedger } from '../src/lib/consent/audit-export';
import { resolveSelfConsentAccess } from '../src/lib/consent/self-consent';
import { resolveViewerRelation } from '../src/lib/privacy/viewer-relation';
import { isResnHidden, isResnLocked } from '../src/lib/privacy/resn-enforcement';
import { applyMemberVisibility, redactMember } from '../src/lib/privacy/member-redaction';
import { resolveVisibilityWithSettings } from '../src/lib/privacy/relationship-visibility-settings';
import {
  calculateRelationshipDistance,
} from '../src/lib/privacy/relationship-privacy';
import {
  defaultFamilyPrivacySettings,
  isPosthumouslyPublic,
  normalizeFamilyPrivacySettings,
  type FamilyPrivacySettingsValue,
} from '../src/lib/privacy/family-privacy-settings';
import {
  filterRelationshipsForViewer,
  type MemberVisibilityDecision,
} from '../src/lib/privacy/relationshipVisibility';
import { validatePhotoUpload, type PhotoMime } from '../src/lib/photo/photoFile';
import { extractPhotoPayload } from '../src/lib/photo/multipart';
import { computeLivingStats } from '../src/lib/stats/living-stats';
import { findDuplicateCandidates } from '../src/lib/dedup/duplicateDetector';
import {
  isParentChildConnected,
  planRelationshipRewire,
  planEventReassign,
} from '../src/lib/dedup/mergeMembers';
import { buildMergeJournal, planUnmerge, type RewireSide, type MergeJournal } from '../src/lib/dedup/mergeJournal';
import {
  assessMergeRisk,
  isGenerationConnected,
} from '../src/lib/dedup/mergeApproval';
import { computeUpcomingBirthdays } from '../src/lib/stats/upcoming-birthdays';
import { buildTreeJsonExport } from '../src/lib/portability/treeJsonExport';
import { buildPhotoZipManifest } from '../src/lib/portability/photoZipExport';
import { computeUpcomingAnniversaries } from '../src/lib/stats/upcoming-anniversaries';
import { computeCitationCoverage } from '../src/lib/stats/citation-coverage';
import { computeNextAnniversaries } from '../src/lib/anniversaries/nextAnniversaries';
import { buildIcsFeed, effectiveHaulDate } from '../src/lib/calendar/icsFeed';
import { computeGenerations } from '../src/lib/stats/generations';
import { computePlaceDistribution } from '../src/lib/stats/place-distribution';
import { computeFamilySizeStats } from '../src/lib/stats/family-size-stats';
import { computeOldestLiving } from '../src/lib/stats/oldest-living';
import { computePlaceDistribution as computePlaceCoordDistribution } from '../src/lib/places/distribution/placeDistribution';
import { computeMarriageMonths, type MarriagePairInput } from '../src/lib/stats/marriage-months';
import {
  computeBirthsByCenturyFromEvents,
  computeDeathsByCenturyFromEvents,
  computeDivorcesByCenturyFromEvents,
  computeWeddingsByCenturyFromEvents,
} from '../src/lib/stats/event-entity-reads';
import { computeBirthsByCentury } from '../src/lib/stats/births-by-century';
import { computeDeathsByCentury } from '../src/lib/stats/deaths-by-century';
import { computeWeddingsByCentury } from '../src/lib/stats/weddings-by-century';
import { computeDivorcesByCentury } from '../src/lib/stats/divorces-by-century';
import { isoDateFromPartial, type EntityEventInput } from '../src/lib/stats/event-entity-parity';
import { resolveReadSource } from '../src/lib/stats/read-source';
import { computeChildrenPerFamilyDistribution } from '../src/lib/stats/children-per-family';
import { computeGenerationDepth, computePedigreeCompleteness } from '../src/lib/genealogy/tree-health';
import type { FamilyGraph, ParentEdge } from '../src/lib/genealogy/family-graph';
import type { FamilyMemberRecord } from '../src/lib/adapters/types';
import { createErasureExpressAdapter } from '../src/server/consent/erasure-express-adapter';
import { createWithdrawalExpressAdapter } from '../src/server/consent/withdrawal-express-adapter';
import { createErasurePurgeScheduler } from '../src/server/consent/erasure-purge-scheduler-wiring';
import { createConsentNotificationScheduler } from '../src/server/consent/consent-notification-scheduler-wiring';
import { appendAuditEvent, appendEvent, CONSENT_AUDIT_POLICY_VERSION } from './events';
import {
  ACCOUNT_EVENT_TYPES,
  encodeFeedCursor,
  isFeedRenderedEventType,
  parseActivityFeedQuery,
  parseStoredEventRow,
  projectEventToFeedItem,
  type FeedItem,
} from '../src/lib/feed';
import {
  computeGrowthMetrics,
  GROWTH_METRIC_EVENT_TYPES,
  parseGrowthMetricsQuery,
  roundGrowthMetric,
} from '../src/lib/metrics/kfactor';
import { buildDigestForUser, loadUpcomingReminders, runWeeklyDigestPass, startDigestScheduler, startIcsTokenRotationScheduler } from './digest';
import { startBackupScheduler } from '../src/server/backup/backupScheduler';
import { resolveBackupDir, runBackup } from '../src/server/backup/backupRunner';
import { mailerDisabled } from '../src/lib/digest/mailer';
import { weeklyWindow } from '../src/lib/digest/window';
import { isPrevTokenWithinGrace } from '../src/lib/calendar/tokenLifecycle';
// v417 phase 1: GEDCOM import preview dry-run (no DB writes).
import { detectUploadKind, extractGedcom } from '../src/lib/gedcom/importPipeline';
import { importIndividuals } from '../src/lib/gedcom/importIndividuals';
import { importFamilies } from '../src/lib/gedcom/importFamilies';
import { buildImportPlan } from '../src/lib/gedcom/importPlan';
import { runImportGate } from '../src/lib/gedcom/import-gate';
import { resolveAfterCharsetGate } from '../src/lib/gedcom/lineContinuation';
import { buildMergePlan, type ExistingIdentityIndex } from '../src/lib/gedcom/importMergePlan';
import { gateEntriesFromGedcom } from '../src/lib/gedcom/previewGateEntries';
import { incomingRecordsFromGedcom } from '../src/lib/gedcom/previewIncoming';
import { looksLikeGedcom, parseGedcomUpload } from '../src/lib/gedcom/previewUpload';
import { buildPreviewSummary } from '../src/lib/gedcom/previewSummary';
import { applyImportPlan } from '../src/lib/gedcom/applyImportPlan';
import { createPrismaApplyAdapter } from '../src/lib/gedcom/applyAdapter';
import Database from 'better-sqlite3';
import { normalizePlaceName } from '../src/lib/gedcom/placeBackfillPlan';
import { buildSnapshotPath, parseDatabaseUrl } from '../src/lib/gedcom/undoSnapshot';
import { buildUndoPayload, parseRegistryFile, isExpired } from '../src/lib/gedcom/undoRegistry';

// ─── Config ──────────────────────────────────────────────

const app = express();

// v394: reminder kind label in the ICS SUMMARY feed (deterministic, single source).
const ICS_LABELS: Record<string, string> = {
  birthday: 'Ulang tahun',
  wedding: 'Anniversary nikah',
  haul: 'Haul',
};
const PORT = process.env['API_PORT'] || 3001;
const JWT_SECRET = process.env['JWT_SECRET'] || 'dev-only-insecure-secret-change-me';
const JWT_EXPIRES_IN = '7d';

if (process.env['NODE_ENV'] === 'production' && JWT_SECRET === 'dev-only-insecure-secret-change-me') {
  console.error('❌ FATAL: JWT_SECRET must be set in production. Set the JWT_SECRET env variable.');
  process.exit(1);
}

app.use(cors());
app.use(express.json());

// ─── Types ───────────────────────────────────────────────

interface AuthenticatedRequest<P = Record<string, string>> extends express.Request<P> {
  userId?: string;
}

interface PublicUser {
  id: string;
  email: string;
  name: string;
  familyName: string | null;
  avatar: string | null;
  status: AccountStatus;
  role: AccountRole;
  createdAt: string;
}

// ─── Auth Helpers ────────────────────────────────────────

function signToken(userId: string): string {
  // jti is used by logout to revoke a token without a session table (see
  // revokedTokenIds). exp stays at 7 days as before.
  return jwt.sign({ sub: userId, jti: randomUUID() }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

/**
 * In-memory token revocation list (P2). A stateless JWT cannot be revoked
 * without storing something; for a single-process deployment this suffices:
 * logout records the jti until its original exp, and requireAuth rejects any
 * recorded jti. A process restart empties the list, just like losing any cache.
 */
const revokedTokenIds = new Map<string, number>();
const REVOKED_SWEEP_THRESHOLD = 512;

function pruneRevokedTokens(nowMs: number): void {
  if (revokedTokenIds.size < REVOKED_SWEEP_THRESHOLD) return;
  for (const [jti, expMs] of revokedTokenIds) {
    if (expMs <= nowMs) revokedTokenIds.delete(jti);
  }
}

function isTokenRevoked(jti: string | undefined, nowMs: number): boolean {
  if (jti === undefined) return false;
  const expMs = revokedTokenIds.get(jti);
  if (expMs === undefined) return false;
  if (expMs <= nowMs) {
    revokedTokenIds.delete(jti);
    return false;
  }
  return true;
}

// ─── Auth rate limiting (P2) ─────────────────────────────
// Login is locked per (IP, email): a shared IP does not exhaust another
// account's quota, while password guessing against one account stays limited.
// Register is locked per IP because there is no other identity before an account exists.
const loginLimiter = new FixedWindowRateLimiter({ limit: 20, windowMs: 5 * 60_000 });
const registerLimiter = new FixedWindowRateLimiter({ limit: 10, windowMs: 60 * 60_000 });

function authRateKey(req: express.Request, purpose: string, subject?: string): string {
  return `${req.ip ?? 'unknown'}|${purpose}|${(subject ?? '').trim().toLowerCase()}`;
}

function sendAuthRateLimited(res: express.Response, retryAfterSeconds: number): express.Response {
  res.set('Retry-After', String(retryAfterSeconds));
  return res.status(429).json({ code: 'AUTH_RATE_LIMITED', message: 'Too many attempts; retry later' });
}

function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    familyName: user.familyName,
    avatar: user.avatar,
    status: user.status as AccountStatus,
    role: user.role as AccountRole,
    createdAt: user.createdAt.toISOString(),
  };
}

// ─── Prisma row -> domain mapping ────────────────────────
//
// Pure modules (stats, dedup, portability, share) receive dates as strings,
// not Date: the canonical `FamilyMemberRecord` shape uses
// 'YYYY-MM-DD' (see src/lib/adapters/prisma.adapter.ts). Therefore the
// conversion happens ONCE at the server boundary, instead of widening the
// pure module signature.
//
// Defensive against a double test that injects a raw string (the
// `m.createdAt?.toISOString?.()` pattern in formatMember): src/server tests
// use mock prisma rows whose birthDate is a string.

/** Prisma birthDate (DateTime) or a double-test string -> 'YYYY-MM-DD'. */
function isoDateOnly(value: Date | string): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

/**
 * Prisma `FamilyMember` row -> `FamilyMemberRecord` (src/lib/adapters/types).
 * Mapping equivalent to prisma.adapter.ts: NULL becomes undefined, birthDate
 * DateTime becomes 'YYYY-MM-DD', and free-form column values (gender,
 * maritalStatus, privacyStatus, associations) are normalized to the contract
 * union. The narrow cast applies only to the three columns that are free
 * string/Json in Prisma, not a domain union.
 */
function toFamilyMemberRecord(m: FamilyMember): FamilyMemberRecord {
  return {
    id: m.id,
    treeId: m.treeId,
    name: m.name,
    nickname: m.nickname ?? undefined,
    marga: m.marga ?? undefined,
    birthDate: isoDateOnly(m.birthDate),
    deathDate: m.deathDate ?? undefined,
    birthDateGed: m.birthDateGed ?? undefined,
    deathDateGed: m.deathDateGed ?? undefined,
    birthPlace: m.birthPlace ?? undefined,
    currentLocation: m.currentLocation ?? undefined,
    profession: m.profession ?? undefined,
    education: m.education ?? undefined,
    // Values outside the three usual genders fall back to 'other' (the export
    // route behavior before type tightening, preserved as is).
    gender: (['male', 'female', 'other'].includes(m.gender ?? '') ? m.gender : 'other') as FamilyMemberRecord['gender'],
    sexGed: m.sexGed ?? undefined,
    associations: (m.associations ?? undefined) as unknown[] | undefined,
    photoUrl: m.photoUrl ?? undefined,
    email: m.email ?? undefined,
    phone: m.phone ?? undefined,
    isAlive: m.isAlive,
    privacyStatus: (m.privacyStatus ?? undefined) as FamilyMemberRecord['privacyStatus'],
    generation: m.generation,
    maritalStatus: (
      ['single', 'married', 'divorced', 'widowed'].includes(m.maritalStatus) ? m.maritalStatus : 'single'
    ) as FamilyMemberRecord['maritalStatus'],
    notes: m.notes ?? undefined,
    createdAt: m.createdAt?.toISOString?.(),
    updatedAt: m.updatedAt?.toISOString?.(),
  };
}

/**
 * Express middleware that verifies JWT from Authorization header.
 * Attaches `userId` to request on success.
 *
 * Per-request account state check (P2-1): JWTs are stateless with 7 day
 * expiry, so the token alone cannot prove the account is still usable.
 * Every request re-reads the account from the database:
 *   - disabled -> 401 ACCOUNT_DISABLED (this is what "disable cuts all
 *     sessions" means in practice: every outstanding token stops working
 *     on its next request)
 *   - pending  -> 403 ACCOUNT_PENDING
 */
// ─── Member photo (v398 phase 1 local) ───────────────────
//
// Files are stored in an uploads directory OUTSIDE the public webroot with
// an internal UUID name that the server always generates (never client
// input, no path traversal). photoUrl stores the GET endpoint plus a file
// marker (?f=<uuid>.<ext>), so existing component rendering keeps working
// without a new mapping table. The directory can be redirected via
// PHOTO_UPLOADS_DIR for testing.
const PHOTO_EXT: Record<PhotoMime, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function photoUploadsDir(): string {
  return process.env['PHOTO_UPLOADS_DIR'] || path.join(process.cwd(), 'data', 'uploads');
}

/** Valid file name, exactly the server-generated UUID.ext pattern. */
function safePhotoFileName(photoUrl: string | null | undefined): string | null {
  if (!photoUrl) return null;
  const m = /[?&]f=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp))$/.exec(photoUrl);
  return m ? m[1] : null;
}

function photoFilePath(member: { photoUrl?: string | null }): string | null {
  const name = safePhotoFileName(member.photoUrl);
  return name === null ? null : path.join(photoUploadsDir(), name);
}

function photoEndpointUrl(memberId: string, fileName: string): string {
  return `/api/v1/members/${memberId}/photo?f=${fileName}`;
}

async function requireAuth(req: AuthenticatedRequest, res: express.Response, next: express.NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ code: 'UNAUTHORIZED', message: 'Missing or invalid Authorization header' });
    return;
  }
  const token = authHeader.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;
    if (typeof payload.sub !== 'string') {
      res.status(401).json({ code: 'UNAUTHORIZED', message: 'Invalid token payload' });
      return;
    }
    if (isTokenRevoked(typeof payload.jti === 'string' ? payload.jti : undefined, Date.now())) {
      res.status(401).json({ code: 'UNAUTHORIZED', message: 'Token has been revoked (logged out)' });
      return;
    }
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      res.status(401).json({ code: 'UNAUTHORIZED', message: 'Account no longer exists' });
      return;
    }
    if (user.status === 'disabled') {
      res.status(401).json({ code: 'ACCOUNT_DISABLED', message: 'This account has been disabled' });
      return;
    }
    if (user.status === 'pending') {
      res.status(403).json({ code: 'ACCOUNT_PENDING', message: 'This account is waiting for activation by an owner' });
      return;
    }
    req.userId = user.id;
    next();
  } catch {
    res.status(401).json({ code: 'UNAUTHORIZED', message: 'Token expired or invalid' });
  }
}

// ─── v445 phase 2: per-family relationship-privacy settings ─────────
// Read the active family settings. No row means the default (pure function).
// Always query directly per request: there is NO application-level cache, so
// a change to N or the mode applies on the next request without a deploy.
async function getActiveFamilyPrivacySettings(treeId: string): Promise<FamilyPrivacySettingsValue> {
  const row = await prisma.familyPrivacySettings.findUnique({ where: { treeId } });
  if (!row) return defaultFamilyPrivacySettings();
  const norm = normalizeFamilyPrivacySettings({
    relationshipSteps: row.relationshipSteps,
    relationshipMode: row.relationshipMode,
    posthumousYears: row.posthumousYears,
  });
  // Broken DB row (value out of range, for example from a manual import):
  // each invalid field falls back to its per-field default, the rest is kept.
  // `value` is declared optional in the pure module even though its
  // implementation always fills it, so an empty object fallback keeps the type honest.
  const normalized = norm.value ?? {};
  const def = defaultFamilyPrivacySettings();
  return {
    relationshipSteps: normalized.relationshipSteps ?? def.relationshipSteps,
    relationshipMode: normalized.relationshipMode ?? def.relationshipMode,
    posthumousYears: normalized.posthumousYears ?? def.posthumousYears,
  };
}

/**
 * Admin gate (P2-1): the caller must hold role 'owner' AND status 'active'.
 * Runs after requireAuth; re-reads the account so the check is per-request
 * honest even if a role changed mid-session.
 */
async function requireOwner(req: AuthenticatedRequest, res: express.Response, next: express.NextFunction): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: req.userId! },
    select: { role: true, status: true },
  });
  if (!user || user.role !== 'owner' || user.status !== 'active') {
    res.status(403).json({ code: 'OWNER_REQUIRED', message: 'This action requires an active owner account' });
    return;
  }
  next();
}

// ─── Auth Routes ─────────────────────────────────────────

app.post('/api/v1/auth/register', async (req, res) => {
  try {
    const registerLimit = registerLimiter.check(authRateKey(req, 'register'));
    if (!registerLimit.allowed) return sendAuthRateLimited(res, registerLimit.retryAfterSeconds);

    const { email, password, name, familyName } = req.body;
    const invitationToken =
      typeof req.body?.invitationToken === 'string' && req.body.invitationToken !== ''
        ? req.body.invitationToken.trim()
        : undefined;

    // Input validation
    if (!email || !password || !name) {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'email, password, and name are required' });
    }
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'Password must be at least 8 characters' });
    }

    // Invitation gate (P2-3, fail-closed): when a registration carries an
    // invitation token, a dead or unknown token blocks account creation
    // outright. The account is only created for a live invitation, so a
    // rejected link can never mint a session or a membership row.
    let invitation: Invitation | null = null;
    if (invitationToken !== undefined) {
      invitation = await prisma.invitation.findUnique({ where: { token: invitationToken } });
      if (!invitation) {
        // Unknown token: no invitation row exists, so there is no fact to
        // append; the honest answer is 404 and no account is created.
        return res.status(404).json({ code: 'INVITATION_NOT_FOUND', message: 'Invitation not found' });
      }
      const failureCode = invitationFailureCode(invitationState(invitation, new Date()));
      if (failureCode !== null) {
        const messages: Record<string, string> = {
          INVITATION_EXPIRED: 'This invitation link has expired',
          INVITATION_REVOKED: 'This invitation link has been revoked',
          INVITATION_EXHAUSTED: 'This invitation link has no uses left',
        };
        // Audit the failed attempt (P2-2 funnel): no actor account exists,
        // subjectUserId stays null because no account was created.
        const usedEvent = buildInvitationUsedEvent({
          actorUserId: null,
          familyTreeId: invitation.treeId,
          invitationId: invitation.id,
          invitationType: invitation.type as InvitationType,
          result: 'failure',
          reason: failureCode,
          subjectUserId: null,
        });
        await appendEvent(usedEvent.type, usedEvent.actorUserId, usedEvent.familyTreeId, usedEvent.payload);
        return res.status(410).json({ code: failureCode, message: messages[failureCode] });
      }
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(409).json({ code: 'EMAIL_EXISTS', message: 'Email is already registered' });

    // Bootstrap rule (ADR 0002): the first account on an empty user table is
    // born active with role owner so a fresh install can administer itself.
    // Every later registration is born pending and waits for owner approval.
    // Precedence note (P2-3): an invitation row cannot exist on an empty
    // user table (its creator is a foreign key, cascading on delete), so a
    // live invitationToken implies user count >= 1 and the bootstrap path
    // below stays reserved for the no-token first account. The first
    // account is therefore still born active owner, invitation or not.
    const bootstrap = bootstrapAccountState(await prisma.user.count());

    const passwordHash = await bcrypt.hash(password, 12);

    if (bootstrap.status === 'active') {
      const user = await prisma.user.create({
        data: { email, password: passwordHash, name, familyName, status: bootstrap.status, role: bootstrap.role },
      });
      const token = signToken(user.id);
      return res.status(201).json({ user: toPublicUser(user), token });
    }

    // Pending registration, possibly consuming a live invitation (P2-3).
    // The three writes are one unit: account, use increment, membership.
    const now = new Date();
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { email, password: passwordHash, name, familyName, status: bootstrap.status, role: bootstrap.role },
      });
      if (invitation !== null) {
        await tx.invitation.update({
          where: { id: invitation.id },
          data: { usedCount: { increment: 1 }, lastUsedAt: now },
        });
        await tx.treeMember.create({
          data: { treeId: invitation.treeId, userId: created.id, role: invitation.grantedRole },
        });
      }
      return created;
    });

    if (invitation !== null) {
      // Audit the successful use first (P2-2 funnel): the actor is the new
      // account itself; a personal invitation is consumed here (single use).
      const usedEvent = buildInvitationUsedEvent({
        actorUserId: user.id,
        familyTreeId: invitation.treeId,
        invitationId: invitation.id,
        invitationType: invitation.type as InvitationType,
        result: 'success',
        subjectUserId: user.id,
      });
      await appendEvent(usedEvent.type, usedEvent.actorUserId, usedEvent.familyTreeId, usedEvent.payload);
    }

    // No token is issued. Tell the truth about the account state so the UI
    // can show a "waiting for activation" screen. Audit fact first (P2-2):
    // the event is written before any projection.
    const event = buildAccountPendingCreatedEvent(user.id);
    await appendEvent(event.type, event.actorUserId, event.familyTreeId, event.payload);

    // In-app notifications are a projection of the emitted event (P2-1
    // behavior unchanged: one notification per active owner).
    const activeOwners = await prisma.user.findMany({
      where: { role: 'owner', status: 'active' },
      select: { id: true },
    });
    if (activeOwners.length > 0) {
      await prisma.notification.createMany({
        data: projectPendingCreatedNotifications(event, activeOwners, {
          id: user.id,
          email: user.email,
          name: user.name,
        }),
      });
    }
    res.status(202).json({
      user: toPublicUser(user),
      message: 'Account created. It is waiting for activation by an owner before you can sign in.',
    });
  } catch (e) {
    res.status(500).json({ code: 'AUTH_ERROR', message: (e as Error).message });
  }
});

app.post('/api/v1/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'email and password are required' });
    }

    // Limiter per (IP, email): a hit is only recorded after a valid body so
    // a broken request does not exhaust a legitimate account's quota.
    const loginLimit = loginLimiter.check(authRateKey(req, 'login', typeof email === 'string' ? email : ''));
    if (!loginLimit.allowed) return sendAuthRateLimited(res, loginLimit.retryAfterSeconds);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
    }

    // Account state gate (P2-1): pending accounts never receive a token;
    // disabled accounts are refused outright.
    if (user.status === 'pending') {
      return res.status(403).json({ code: 'ACCOUNT_PENDING', message: 'This account is waiting for activation by an owner' });
    }
    if (user.status === 'disabled') {
      return res.status(403).json({ code: 'ACCOUNT_DISABLED', message: 'This account has been disabled' });
    }

    const token = signToken(user.id);
    res.json({ user: toPublicUser(user), token });
  } catch (e) {
    res.status(500).json({ code: 'AUTH_ERROR', message: (e as Error).message });
  }
});

app.get('/api/v1/auth/session', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) return res.status(404).json({ code: 'NOT_FOUND', message: 'User not found' });
    res.json({ user: toPublicUser(user) });
  } catch (e) {
    res.status(500).json({ code: 'AUTH_ERROR', message: (e as Error).message });
  }
});

app.post('/api/v1/auth/logout', (req, res) => {
  // P2: stateless JWT, so the only revocation without a session table is to
  // block the jti until its original exp. A broken/expired token still gets 204:
  // logout must not fail just because the token is no longer valid.
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    try {
      const payload = jwt.verify(authHeader.slice(7), JWT_SECRET) as jwt.JwtPayload;
      const jti = typeof payload.jti === 'string' ? payload.jti : null;
      if (jti !== null) {
        const expMs = typeof payload.exp === 'number' ? payload.exp * 1000 : Date.now() + 7 * 86_400_000;
        revokedTokenIds.set(jti, expMs);
        pruneRevokedTokens(Date.now());
      }
    } catch {
      // Invalid token: nothing to revoke.
    }
  }
  return res.status(204).send();
});

// ─── Admin: Account Management (P2-1) ────────────────────
// All routes require an active owner. The state machine and the
// last-owner guard live in src/lib/account-states (pure, unit tested).

function formatAccount(user: User) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    familyName: user.familyName,
    avatar: user.avatar,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt.toISOString(),
  };
}

// v406: SQLite backup file listing (owner only).
app.get('/api/v1/backups', requireAuth, requireOwner, async (_req: AuthenticatedRequest, res) => {
  try {
    const dir = resolveBackupDir();
    let names: string[] = [];
    try {
      names = fs.readdirSync(dir);
    } catch {
      names = [];
    }
    const backups = names
      .filter((n) => n.endsWith('.db'))
      .map((n) => {
        const full = path.join(dir, n);
        const st = fs.statSync(full);
        return { name: n, sizeBytes: st.size, createdAt: st.birthtime.toISOString() };
      })
      .sort((a, b) => (a.name < b.name ? 1 : a.name > b.name ? -1 : 0));
    res.json({ backups });
  } catch (e) {
    res.status(500).json({ code: 'BACKUP_LIST_ERROR', message: (e as Error).message });
  }
});

// v406: trigger a manual backup (owner only).
app.post('/api/v1/backups', requireAuth, requireOwner, async (_req: AuthenticatedRequest, res) => {
  try {
    const result = await runBackup();
    if (!result.ok) {
      res.status(500).json({ code: 'BACKUP_FAILED', message: result.error ?? 'backup failed' });
      return;
    }
    res.json(result);
  } catch (e) {
    res.status(500).json({ code: 'BACKUP_FAILED', message: (e as Error).message });
  }
});

app.get('/api/v1/admin/accounts', requireAuth, requireOwner, async (_req: AuthenticatedRequest, res) => {
  try {
    const users = await prisma.user.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ accounts: users.map(formatAccount) });
  } catch (e) {
    res.status(500).json({ code: 'ADMIN_ERROR', message: (e as Error).message });
  }
});

app.post('/api/v1/admin/accounts/:id/activate', requireAuth, requireOwner, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return res.status(404).json({ code: 'NOT_FOUND', message: 'Account not found' });
    if (!canTransition(target.status as AccountStatus, 'active')) {
      return res.status(409).json({ code: 'INVALID_TRANSITION', message: `Cannot activate an account in status '${target.status}'` });
    }

    const updated = await prisma.user.update({ where: { id: target.id }, data: { status: 'active' } });
    // Fact first, then the projection: notify the user that their account
    // is now usable (R-74.7) with a row derived from the emitted event.
    const event = buildAccountActivatedEvent(req.userId!, updated.id);
    await appendEvent(event.type, event.actorUserId, event.familyTreeId, event.payload);
    await prisma.notification.create({ data: projectAccountActivatedNotification(event) });
    res.json({ account: formatAccount(updated) });
  } catch (e) {
    res.status(500).json({ code: 'ADMIN_ERROR', message: (e as Error).message });
  }
});

app.post('/api/v1/admin/accounts/:id/disable', requireAuth, requireOwner, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return res.status(404).json({ code: 'NOT_FOUND', message: 'Account not found' });
    if (!canTransition(target.status as AccountStatus, 'disabled')) {
      return res.status(409).json({ code: 'INVALID_TRANSITION', message: `Cannot disable an account in status '${target.status}'` });
    }

    // Last-owner guard (R-73.5) + self-disable refusal, pure logic.
    const otherActiveOwnerCount = await prisma.user.count({
      where: { role: 'owner', status: 'active', id: { not: target.id } },
    });
    const decision = reviewDisableAction({
      actorId: req.userId!,
      targetId: target.id,
      targetRole: target.role as AccountRole,
      targetStatus: target.status as AccountStatus,
      otherActiveOwnerCount,
    });
    if (!decision.allowed) {
      const message =
        decision.code === 'LAST_OWNER_GUARD'
          ? 'Cannot disable the last active owner. Promote another owner first.'
          : 'You cannot disable your own account.';
      return res.status(403).json({ code: decision.code, message });
    }

    const updated = await prisma.user.update({ where: { id: target.id }, data: { status: 'disabled' } });
    // Fact only: P2-1 sends no notification on disable, and that external
    // behavior stays unchanged; the audit event is still recorded.
    const event = buildAccountDisabledEvent(req.userId!, updated.id);
    await appendEvent(event.type, event.actorUserId, event.familyTreeId, event.payload);
    res.json({ account: formatAccount(updated) });
  } catch (e) {
    res.status(500).json({ code: 'ADMIN_ERROR', message: (e as Error).message });
  }
});

app.post('/api/v1/admin/accounts/:id/enable', requireAuth, requireOwner, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return res.status(404).json({ code: 'NOT_FOUND', message: 'Account not found' });
    if (target.status !== 'disabled') {
      return res.status(409).json({ code: 'INVALID_TRANSITION', message: `Cannot enable an account in status '${target.status}'` });
    }

    const updated = await prisma.user.update({ where: { id: target.id }, data: { status: 'active' } });
    // Fact first, then the projection: enabling reuses the P2-1 activated
    // notification, now derived from the emitted event.
    const event = buildAccountEnabledEvent(req.userId!, updated.id);
    await appendEvent(event.type, event.actorUserId, event.familyTreeId, event.payload);
    await prisma.notification.create({ data: projectAccountActivatedNotification(event) });
    res.json({ account: formatAccount(updated) });
  } catch (e) {
    res.status(500).json({ code: 'ADMIN_ERROR', message: (e as Error).message });
  }
});

// ─── Event store (read-only, P2-2) ───────────────────────
// Append-only audit surface for owners: the 50 most recent events, with an
// optional exact type filter. There is deliberately no UI, no update
// endpoint, and no delete endpoint.

function formatEvent(e: Event) {
  let payload: unknown = null;
  try {
    payload = JSON.parse(e.payloadJson);
  } catch {
    payload = null;
  }
  return {
    type: e.type,
    actorUserId: e.actorUserId,
    familyTreeId: e.familyTreeId,
    createdAt: e.createdAt,
    payload,
  };
}

app.get('/api/v1/admin/events', requireAuth, requireOwner, async (req: AuthenticatedRequest, res) => {
  try {
    const requestedType = req.query['type'];
    if (requestedType !== undefined && (typeof requestedType !== 'string' || !isEventType(requestedType))) {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'Unknown event type filter' });
    }
    const events = await prisma.event.findMany({
      where: requestedType !== undefined ? { type: requestedType } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ events: events.map(formatEvent) });
  } catch (e) {
    res.status(500).json({ code: 'ADMIN_ERROR', message: (e as Error).message });
  }
});

// ─── Notifications (in-app, P2-1) ────────────────────────
// Delivery stays inside this server: no email, no external push.
// Known types: ACCOUNT_PENDING_CREATED, ACCOUNT_ACTIVATED.

function formatNotification(n: Notification) {
  let payload: unknown = null;
  try {
    payload = JSON.parse(n.payloadJson);
  } catch {
    payload = null;
  }
  return {
    id: n.id,
    type: n.type,
    payload,
    readAt: n.readAt ? n.readAt.toISOString() : null,
    createdAt: n.createdAt.toISOString(),
  };
}

app.get('/api/v1/notifications', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: req.userId! },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.notification.count({ where: { userId: req.userId!, readAt: null } }),
    ]);
    res.json({ notifications: notifications.map(formatNotification), unreadCount });
  } catch (e) {
    res.status(500).json({ code: 'NOTIFICATION_ERROR', message: (e as Error).message });
  }
});

app.post('/api/v1/notifications/:id/read', requireAuth, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    // Ownership is part of the lookup: one account can never mark or even
    // probe another account's notifications.
    const notification = await prisma.notification.findFirst({
      where: { id: req.params.id, userId: req.userId! },
    });
    if (!notification) return res.status(404).json({ code: 'NOT_FOUND', message: 'Notification not found' });

    const updated = await prisma.notification.update({
      where: { id: notification.id },
      // Keep the original readAt when already read (idempotent).
      data: { readAt: notification.readAt ?? new Date() },
    });
    res.json({ notification: formatNotification(updated) });
  } catch (e) {
    res.status(500).json({ code: 'NOTIFICATION_ERROR', message: (e as Error).message });
  }
});

app.post('/api/v1/notifications/read-all', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const result = await prisma.notification.updateMany({
      where: { userId: req.userId!, readAt: null },
      data: { readAt: new Date() },
    });
    res.json({ updated: result.count });
  } catch (e) {
    res.status(500).json({ code: 'NOTIFICATION_ERROR', message: (e as Error).message });
  }
});

// ─── Activity feed (P2-6, ADR 0006) ──────────────────────
//
// READ-ONLY application layer over the P2-2 event store. This handler
// appends nothing, writes no table, and never widens the event
// vocabulary: it only filters, projects and pages stored events. The
// pure decisions live in src/lib/feed (query parsing, cursor codec,
// visibility rules, minimization projector); the SQL below mirrors
// isEventVisibleInFeed: trees the caller is a TreeMember of (any role
// may read, per the ADR 0002 matrix) plus account events that concern
// the caller (payload subjectUserId or envelope actorUserId). Account
// events about other people stay out of everyone's feed.

app.get('/api/v1/activity-feed', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = parseActivityFeedQuery({
      type: req.query['type'],
      limit: req.query['limit'],
      before: req.query['before'],
    });
    if (!parsed.ok) {
      return res.status(400).json({ code: parsed.code, message: parsed.message });
    }

    const memberships = await prisma.treeMember.findMany({
      where: { userId: req.userId! },
      select: { treeId: true },
    });
    const treeIds = memberships.map((membership) => membership.treeId);

    // Keyset pagination on (createdAt, id): the next page is strictly
    // older than the cursor tuple, so re-reading a cursor is idempotent.
    // Empty objects keep the AND list flat without importing Prisma types.
    const cursorClause =
      parsed.before !== null
        ? {
            OR: [
              { createdAt: { lt: new Date(parsed.before.createdAt) } },
              { AND: [{ createdAt: new Date(parsed.before.createdAt) }, { id: { lt: parsed.before.id } }] },
            ],
          }
        : {};
    const typeClause = parsed.typeFilter !== null ? { type: { in: parsed.typeFilter } } : {};

    const events = await prisma.event.findMany({
      where: {
        AND: [
          {
            OR: [
              { familyTreeId: { in: treeIds } },
              {
                AND: [
                  { type: { in: [...ACCOUNT_EVENT_TYPES] } },
                  {
                    OR: [
                      { actorUserId: req.userId! },
                      // Account payloads carry exactly one key
                      // (subjectUserId), so a quoted id match inside
                      // payloadJson can only hit that subject.
                      { payloadJson: { contains: `"${req.userId}"` } },
                    ],
                  },
                ],
              },
            ],
          },
          cursorClause,
          typeClause,
        ],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: parsed.limit + 1,
    });

    const page = events.slice(0, parsed.limit);
    const items: FeedItem[] = [];
    for (const row of page) {
      const source = parseStoredEventRow(row);
      // P2-5 fence: CHANGE_* rows share the tree scope but stay out of
      // the feed until the deferred feed-item decision (ADR 0009).
      if (source !== null && isFeedRenderedEventType(source.envelope.type)) {
        items.push(projectEventToFeedItem(source));
      }
    }
    const lastRow = page[page.length - 1];
    const nextCursor =
      events.length > parsed.limit && lastRow !== undefined
        ? encodeFeedCursor({ id: lastRow.id, createdAt: lastRow.createdAt.toISOString() })
        : null;
    res.json({ items, nextCursor });
  } catch (e) {
    res.status(500).json({ code: 'FEED_ERROR', message: (e as Error).message });
  }
});

// ─── Growth metrics (P2-8, ADR 0007) ─────────────────────
//
// READ-ONLY owner dashboard over the P2-2 event store plus TreeMember and
// User rows. This handler appends nothing and writes no table: it projects
// stored events into weekly buckets (pure logic in src/lib/metrics/kfactor)
// and counts trees with an active editor from live membership rows, not
// from events. The funnel stays labeled an inference until the product has
// its own data, and none of these numbers ever reach an export surface.

app.get('/api/v1/admin/metrics/growth', requireAuth, requireOwner, async (req: AuthenticatedRequest, res) => {
  try {
    const parsedQuery = parseGrowthMetricsQuery({ weeks: req.query['weeks'] });
    if (!parsedQuery.ok) {
      return res.status(400).json({ code: parsedQuery.code, message: parsedQuery.message });
    }

    // Full history of the five metric types: the k-factor denominator needs
    // every activation ever recorded, not just the requested window.
    const rows = await prisma.event.findMany({
      where: { type: { in: [...GROWTH_METRIC_EVENT_TYPES] } },
      orderBy: { createdAt: 'asc' },
      select: { type: true, payloadJson: true, createdAt: true },
    });
    const metrics = computeGrowthMetrics(rows, { weeks: parsedQuery.weeks, now: new Date() });
    if (!metrics.ok) {
      return res.status(400).json({ code: metrics.code, message: metrics.message });
    }

    // Serialization boundary: rates keep exact fractions in the module and
    // round to 4 decimals only here, in the response.
    const weeks = metrics.weeks.map((week) => ({
      ...week,
      k: roundGrowthMetric(week.k),
      pakaiRate: roundGrowthMetric(week.pakaiRate),
      aktivasiRate: roundGrowthMetric(week.aktivasiRate),
    }));

    const [memberships, activeUsers] = await Promise.all([
      prisma.treeMember.findMany({ select: { treeId: true, userId: true, role: true } }),
      prisma.user.findMany({ where: { status: 'active' }, select: { id: true } }),
    ]);
    const activeUserIds = new Set(activeUsers.map((user) => user.id));
    const treesWithMembers = new Set(memberships.map((membership) => membership.treeId));
    const treesWithActiveEditor = new Set(
      memberships
        .filter((membership) => membership.role === 'editor' && activeUserIds.has(membership.userId))
        .map((membership) => membership.treeId),
    );
    const treesWithActiveEditorPct =
      treesWithMembers.size === 0
        ? 0
        : Math.round((100 * treesWithActiveEditor.size) / treesWithMembers.size) / 100;

    res.json({ weeks, treesWithActiveEditorPct });
  } catch (e) {
    res.status(500).json({ code: 'METRICS_ERROR', message: (e as Error).message });
  }
});

// ─── Weekly digest (P2-7, ADR 0008) ──────────────────────
//
// GET /digest/weekly is the PREVIEW: it renders the digest the caller
// would receive for the last complete ISO week, even when the caller has
// not opted in (you can look before you switch on). PUT
// /digest/preferences flips only the caller's own digestOptIn column,
// one boolean, nothing else. Both are read-or-own-row surfaces behind
// requireAuth.
//
// POST /admin/digest/send is the owner's manual trigger and fails
// closed: without SMTP_URL there is no mailer and the endpoint answers
// 503 instead of pretending a send happened.

app.get('/api/v1/digest/weekly', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: { id: true, name: true, digestOptIn: true },
    });
    if (user === null) {
      return res.status(401).json({ code: 'UNAUTHORIZED', message: 'Account not found' });
    }
    const window = weeklyWindow(new Date());
    const [memberships, events, trees] = await Promise.all([
      prisma.treeMember.findMany({ where: { userId: user.id }, select: { treeId: true } }),
      prisma.event.findMany({
        where: { createdAt: { gte: window.startAt, lt: window.endAt } },
        orderBy: { createdAt: 'asc' },
        select: { id: true, type: true, actorUserId: true, familyTreeId: true, createdAt: true },
      }),
      prisma.familyTree.findMany({ select: { id: true, name: true } }),
    ]);
    const actorIds = [
      ...new Set(events.map((event) => event.actorUserId).filter((id): id is string => id !== null)),
    ];
    const actors =
      actorIds.length === 0
        ? []
        : await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } });
    const reminders = await loadUpcomingReminders(memberships.map((membership) => membership.treeId));
    const digest = await buildDigestForUser(
      { id: user.id, name: user.name },
      window,
      events,
      trees,
      actors,
      memberships.map((membership) => membership.treeId),
      reminders,
    );
    res.json({
      window: { startAt: window.startAt.toISOString(), endAt: window.endAt.toISOString() },
      optIn: user.digestOptIn,
      empty: digest.empty,
      subject: digest.empty ? null : digest.subject,
      body: digest.empty ? null : digest.body,
    });
  } catch (e) {
    res.status(500).json({ code: 'DIGEST_PREVIEW_ERROR', message: (e as Error).message });
  }
});

app.put('/api/v1/digest/preferences', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as { optIn?: unknown } | null | undefined;
    if (typeof body !== 'object' || body === null || typeof body.optIn !== 'boolean') {
      return res.status(400).json({
        code: 'DIGEST_PREF_INVALID',
        message: 'Body must be a JSON object with a boolean optIn field',
      });
    }
    // Only the caller's own row, only the consent column: one boolean in,
    // one boolean out, no other column can move through this endpoint.
    const user = await prisma.user.update({
      where: { id: req.userId! },
      data: { digestOptIn: body.optIn },
      select: { digestOptIn: true },
    });
    res.json({ optIn: user.digestOptIn });
  } catch (e) {
    res.status(500).json({ code: 'DIGEST_PREF_ERROR', message: (e as Error).message });
  }
});

app.post('/api/v1/admin/digest/send', requireAuth, requireOwner, async (_req: AuthenticatedRequest, res) => {
  try {
    if (mailerDisabled()) {
      return res
        .status(503)
        .json({ code: 'DIGEST_MAIL_DISABLED', message: 'SMTP_URL is not set; the digest mailer is disabled' });
    }
    const summary = await runWeeklyDigestPass();
    res.json(summary);
  } catch (e) {
    res.status(500).json({ code: 'DIGEST_SEND_ERROR', message: (e as Error).message });
  }
});

// ─── Tree membership helpers (P2-3, ADR 0002 + 0004) ──────

/**
 * Resolves the caller's role on one tree. A TreeMember row is the source
 * of truth; an installation owner (requireAuth already guarantees the
 * account is active) may administer any tree per ADR 0002. Null means the
 * caller holds no role on this tree.
 */
async function resolveTreeRole(userId: string, treeId: string): Promise<TreeRole | null> {
  const membership = await prisma.treeMember.findUnique({
    where: { treeId_userId: { treeId, userId } },
  });
  if (membership) return membership.role as TreeRole;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  return user !== null && user.role === 'owner' ? 'owner' : null;
}

type TreeGuard =
  | { ok: true; role: TreeRole }
  | { ok: false; statusCode: number; code: string; message: string };

/**
 * One guard for every tree-scoped route: 404 when the tree does not exist,
 * 403 FORBIDDEN_TREE when the caller's role cannot perform the action
 * (matrix in src/lib/invitations, ADR 0002).
 */
async function guardTreeAction(userId: string, treeId: string, action: TreeAction): Promise<TreeGuard> {
  const tree = await prisma.familyTree.findUnique({ where: { id: treeId }, select: { id: true } });
  if (!tree) return { ok: false, statusCode: 404, code: 'NOT_FOUND', message: 'Tree not found' };
  const role = await resolveTreeRole(userId, treeId);
  if (role === null || !canPerformTreeAction(role, action)) {
    return {
      ok: false,
      statusCode: 403,
      code: 'FORBIDDEN_TREE',
      message: `Your role on this tree does not allow this action (${action})`,
    };
  }
  return { ok: true, role };
}

// ─── Invitations (P2-3, ADR 0004) ────────────────────────
//
// The full token is returned exactly once, in the creation response; every
// later surface (list, revoke) shows the masked form. The public info
// endpoint is deliberately unauthenticated: a registrant holding only the
// link must see what they are accepting, with no other PII.

const INVITATION_CHANNELS = ['manual', 'wa', 'email'] as const;

/** Base URL for invitation links; the UI route is /register?invite=... */
function invitationBaseUrl(): string {
  return (process.env['PUBLIC_APP_URL'] || 'http://localhost:5173').replace(/\/+$/, '');
}

function formatInvitationSummary(invitation: Invitation, now: Date) {
  const state = invitationState(invitation, now);
  return {
    id: invitation.id,
    treeId: invitation.treeId,
    type: invitation.type,
    grantedRole: invitation.grantedRole,
    channel: invitation.channel,
    state,
    failureCode: invitationFailureCode(state),
    usedCount: invitation.usedCount,
    maxUses: invitation.maxUses,
    remainingUses: remainingUses(invitation),
    tokenMasked: maskInvitationToken(invitation.token),
    expiresAt: invitation.expiresAt.toISOString(),
    revokedAt: invitation.revokedAt ? invitation.revokedAt.toISOString() : null,
    lastUsedAt: invitation.lastUsedAt ? invitation.lastUsedAt.toISOString() : null,
    createdAt: invitation.createdAt.toISOString(),
  };
}

app.post('/api/v1/trees/:treeId/invitations', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    // Tree owner or installation owner; manage_invitations is owner-only in
    // the ADR 0002 matrix.
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'manage_invitations');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });

    const { type, grantedRole, channel, maxUses } = req.body ?? {};
    if (!isInvitationType(type)) {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'type must be "personal" or "family"' });
    }
    if (!isValidGrantedRole(type, grantedRole)) {
      return res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: 'grantedRole must be "viewer", or "editor" for family invitations; owner cannot be granted',
      });
    }
    if (maxUses !== undefined && type === 'personal') {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'maxUses applies to family invitations only; a personal invitation is single use' });
    }
    let channelValue: string = 'manual';
    if (channel !== undefined) {
      if (typeof channel !== 'string' || !(INVITATION_CHANNELS as readonly string[]).includes(channel)) {
        return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'channel must be "manual", "wa", or "email"' });
      }
      channelValue = channel;
    }

    const now = new Date();
    const invitation = await prisma.invitation.create({
      data: {
        token: generateInvitationToken(),
        type,
        treeId: req.params.treeId,
        createdById: req.userId!,
        grantedRole,
        maxUses: initialMaxUses(type, maxUses),
        channel: channelValue,
        expiresAt: computeExpiresAt(type, now),
      },
    });
    // Audit fact first (P2-2 funnel); familyTreeId rides the envelope.
    const event = buildInvitationCreatedEvent({
      actorUserId: req.userId!,
      familyTreeId: invitation.treeId,
      invitationId: invitation.id,
      invitationType: type,
      channel: channelValue,
      grantedRole,
      expiresAt: invitation.expiresAt,
      maxUses: invitation.maxUses,
    });
    await appendEvent(event.type, event.actorUserId, event.familyTreeId, event.payload);

    // The one and only surface where the full token appears.
    res.status(201).json({
      invitation: {
        ...formatInvitationSummary(invitation, now),
        token: invitation.token,
        url: `${invitationBaseUrl()}/register?invite=${invitation.token}`,
      },
    });
  } catch (e) {
    res.status(500).json({ code: 'INVITATION_ERROR', message: (e as Error).message });
  }
});

app.get('/api/v1/trees/:treeId/invitations', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'manage_invitations');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const now = new Date();
    const invitations = await prisma.invitation.findMany({
      where: { treeId: req.params.treeId },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ invitations: invitations.map((invitation) => formatInvitationSummary(invitation, now)) });
  } catch (e) {
    res.status(500).json({ code: 'INVITATION_ERROR', message: (e as Error).message });
  }
});

app.post('/api/v1/invitations/:id/revoke', requireAuth, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const invitation = await prisma.invitation.findUnique({ where: { id: req.params.id } });
    if (!invitation) return res.status(404).json({ code: 'INVITATION_NOT_FOUND', message: 'Invitation not found' });
    const guard = await guardTreeAction(req.userId!, invitation.treeId, 'manage_invitations');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    if (invitation.revokedAt !== null) {
      return res.status(409).json({ code: 'INVITATION_ALREADY_REVOKED', message: 'This invitation has already been revoked' });
    }

    const now = new Date();
    const updated = await prisma.invitation.update({ where: { id: invitation.id }, data: { revokedAt: now } });
    const event = buildInvitationRevokedEvent({
      actorUserId: req.userId!,
      familyTreeId: updated.treeId,
      invitationId: updated.id,
      invitationType: updated.type as InvitationType,
    });
    await appendEvent(event.type, event.actorUserId, event.familyTreeId, event.payload);
    res.json({ invitation: formatInvitationSummary(updated, now) });
  } catch (e) {
    res.status(500).json({ code: 'INVITATION_ERROR', message: (e as Error).message });
  }
});

/**
 * Public, unauthenticated context for a registration link: what tree, who
 * invites, how long the link lives, how many uses remain. No other PII.
 * Honest dead-state codes: 404 unknown token, 410 expired/revoked/exhausted.
 */
app.get('/api/v1/invitations/:token/info', async (req: express.Request<{ token: string }>, res) => {
  try {
    const invitation = await prisma.invitation.findUnique({
      where: { token: req.params.token },
      include: { tree: { select: { name: true } }, createdBy: { select: { name: true } } },
    });
    if (!invitation) return res.status(404).json({ code: 'INVITATION_NOT_FOUND', message: 'Invitation not found' });
    const now = new Date();
    const failureCode = invitationFailureCode(invitationState(invitation, now));
    if (failureCode !== null) {
      const messages: Record<string, string> = {
        INVITATION_EXPIRED: 'This invitation link has expired',
        INVITATION_REVOKED: 'This invitation link has been revoked',
        INVITATION_EXHAUSTED: 'This invitation link has no uses left',
      };
      return res.status(410).json({ code: failureCode, message: messages[failureCode] });
    }
    res.json(
      buildInvitationContext({
        invitation,
        treeName: invitation.tree.name,
        inviterName: invitation.createdBy.name,
        now,
      }),
    );
  } catch (e) {
    res.status(500).json({ code: 'INVITATION_ERROR', message: (e as Error).message });
  }
});

// ─── Change review (P2-5, ADR 0009) ──────────────────────
//
// Two-version pending edits with one accept gate. Editors and owners
// propose; only owners of that tree decide. Proposals freeze the current
// record into beforeJson and the desired record into afterJson; the live
// row moves only inside the accept transaction, which consumes the
// proposal row in the same commit (the fact that a proposal was accepted
// lives on in the event store, and the content lives on in the record).
// Rejected and distinct are terminal; distinct permanently refuses the
// same afterJson on the same target (410 CHANGE_DISTINCT_TARGET_LOCKED
// on re-submission, 410 CHANGE_TARGET_GONE when the record itself was
// deleted meanwhile). The pure rules live in src/lib/changes; this
// section only enforces roles per tree and persists.

import {
  AUTO_ACCEPT_DEFAULT,
  MEMBER_PROPOSAL_FIELDS,
  RELATIONSHIP_PROPOSAL_FIELDS,
  canonicalizeSnapshotJson,
  isChangeTargetType,
  reviewAutoAccept,
  reviewChangeDecision,
  reviewNewProposal,
  validateReasonNote,
  validateDecisionNote,
  validateTargetSnapshot,
  type ChangeTargetType,
} from '../src/lib/changes';

type ChangeGuard =
  | { ok: true; role: TreeRole }
  | { ok: false; statusCode: number; code: string; message: string };

/** Owner-only gate for every decide endpoint; viewers and editors read 403. */
async function guardTreeOwner(userId: string, treeId: string): Promise<ChangeGuard> {
  const tree = await prisma.familyTree.findUnique({ where: { id: treeId }, select: { id: true } });
  if (!tree) return { ok: false, statusCode: 404, code: 'NOT_FOUND', message: 'Tree not found' };
  const role = await resolveTreeRole(userId, treeId);
  if (role !== 'owner') {
    return { ok: false, statusCode: 403, code: 'FORBIDDEN_TREE', message: 'Only the owner of this tree can decide proposals' };
  }
  return { ok: true, role };
}

function formatChangeProposal(proposal: ChangeProposal) {
  return {
    id: proposal.id,
    treeId: proposal.familyTreeId,
    proposerUserId: proposal.proposerUserId,
    targetType: proposal.targetType,
    targetId: proposal.targetId,
    before: JSON.parse(proposal.beforeJson) as unknown,
    after: JSON.parse(proposal.afterJson) as unknown,
    state: proposal.state,
    reasonNote: proposal.reasonNote,
    autoAccepted: proposal.autoAccepted,
    decidedByUserId: proposal.decidedByUserId,
    decidedAt: proposal.decidedAt ? proposal.decidedAt.toISOString() : null,
    decisionNote: proposal.decisionNote,
    createdAt: proposal.createdAt.toISOString(),
    updatedAt: proposal.updatedAt.toISOString(),
  };
}

/** The live row's proposal-field slice, frozen at propose time. */
function snapshotLiveRecord(targetType: ChangeTargetType, record: FamilyMember | FamilyRelationship): string {
  const fields = targetType === 'relationship' ? RELATIONSHIP_PROPOSAL_FIELDS : MEMBER_PROPOSAL_FIELDS;
  const snapshot: Record<string, unknown> = {};
  for (const field of fields) {
    snapshot[field] = (record as Record<string, unknown>)[field];
  }
  return canonicalizeSnapshotJson(snapshot);
}

/** Loads the live target row and checks it belongs to the tree. */
async function loadLiveTarget(
  targetType: ChangeTargetType,
  targetId: string,
  treeId: string,
): Promise<FamilyMember | FamilyRelationship | null> {
  if (targetType === 'member') {
    const member = await prisma.familyMember.findUnique({ where: { id: targetId } });
    return member !== null && member.treeId === treeId ? member : null;
  }
  const relationship = await prisma.familyRelationship.findUnique({ where: { id: targetId } });
  return relationship !== null && relationship.treeId === treeId ? relationship : null;
}

/** Active tree owners: the audience a new proposal must notify. */
async function activeTreeOwnerIds(treeId: string, excludeUserId: string): Promise<{ id: string }[]> {
  const owners = await prisma.treeMember.findMany({
    where: { treeId, role: 'owner' },
    select: { user: { select: { id: true, status: true } } },
  });
  return owners
    .map((owner) => owner.user)
    .filter((user) => user.status === 'active' && user.id !== excludeUserId)
    .map((user) => ({ id: user.id }));
}

/**
 * S-09a-ii: binds the pure consent wiring to the real infrastructure.
 * appendEvent stays the only writer of the Event table and the
 * Notification createMany stays the only projection write, so this sink
 * adds no new store, it just routes the drafts through the same gates
 * every other event type uses.
 */
const consentEventSink: ConsentEventSink = {
  appendEvent: (envelope) =>
    appendEvent(envelope.type, envelope.actorUserId, envelope.familyTreeId, envelope.payload),
  createNotifications: async (drafts) =>
    prisma.notification.createMany({
      data: drafts.map((d) => ({ userId: d.userId, type: d.type, payloadJson: d.payloadJson })),
    }),
};

/** Applies afterJson to the live row through the existing update path. */
async function applyProposalToLiveRecord(
  targetType: ChangeTargetType,
  targetId: string,
  afterJson: string,
): Promise<{ ok: true } | { ok: false; statusCode: number; code: string; message: string }> {
  const data = JSON.parse(afterJson) as Record<string, unknown>;
  try {
    if (targetType === 'member') {
      await prisma.familyMember.update({ where: { id: targetId }, data });
    } else {
      await prisma.familyRelationship.update({ where: { id: targetId }, data });
    }
    return { ok: true };
  } catch (e) {
    const message = (e as { code?: string }).code;
    if (message === 'P2025') {
      return { ok: false, statusCode: 410, code: 'CHANGE_TARGET_GONE', message: 'The record this proposal edits no longer exists' };
    }
    if (message === 'P2002') {
      return { ok: false, statusCode: 409, code: 'CHANGE_APPLY_CONFLICT', message: 'Applying this proposal would duplicate an existing relationship' };
    }
    throw e;
  }
}

app.post('/api/v1/trees/:treeId/change-proposals', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const { targetType, targetId, afterJson, reasonNote } = req.body ?? {};
    // Proposing needs the same write rights a direct edit needs: editor
    // or owner on this tree, per the ADR 0002 matrix.
    const action = targetType === 'relationship' ? 'create_relationship' : 'edit_member';
    const guard = await guardTreeAction(req.userId!, req.params.treeId, action);
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });

    if (!isChangeTargetType(targetType)) {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'targetType must be "member" or "relationship"' });
    }
    const reason = validateReasonNote(reasonNote);
    if (!reason.ok) return res.status(400).json({ code: 'VALIDATION_ERROR', message: reason.reason });
    const snapshotCheck = validateTargetSnapshot(targetType, afterJson);
    if (!snapshotCheck.ok) return res.status(400).json({ code: 'CHANGE_PAYLOAD_INVALID', message: snapshotCheck.reason });

    const live = await loadLiveTarget(targetType, targetId, req.params.treeId);
    if (!live) {
      return res.status(404).json({ code: 'CHANGE_TARGET_NOT_FOUND', message: 'Target record not found in this tree' });
    }

    // The permanent fence first: content the owner marked distinct on this
    // exact target is refused with 410, before any row is written.
    const distinctRows = await prisma.changeProposal.findMany({
      where: { familyTreeId: req.params.treeId, targetType, targetId, state: 'distinct' },
      select: { targetType: true, targetId: true, afterJson: true },
    });
    const reproposal = reviewNewProposal({
      targetType,
      targetId,
      afterJson: canonicalizeSnapshotJson(afterJson),
      distinctProposals: distinctRows.map((row) => ({
        targetType: row.targetType as ChangeTargetType,
        targetId: row.targetId,
        afterJson: row.afterJson,
      })),
    });
    if (!reproposal.allowed) {
      return res.status(410).json({
        code: reproposal.code,
        message: 'The owner marked this exact content as a different person or record; it cannot be proposed again',
      });
    }

    const beforeJson = snapshotLiveRecord(targetType, live);
    const canonicalAfter = canonicalizeSnapshotJson(afterJson);

    // Narrow auto-accept policy (ADR 0009): default off, editors never.
    const autoAccept = reviewAutoAccept({
      proposerTreeRole: guard.role,
      autoAcceptOptIn: AUTO_ACCEPT_DEFAULT,
    });

    if (autoAccept) {
      const applied = await applyProposalToLiveRecord(targetType, targetId, canonicalAfter);
      if (!applied.ok) return res.status(applied.statusCode).json({ code: applied.code, message: applied.message });
      const proposal = await prisma.changeProposal.create({
        data: {
          familyTreeId: req.params.treeId,
          proposerUserId: req.userId!,
          targetType,
          targetId,
          beforeJson,
          afterJson: canonicalAfter,
          state: 'pending',
          reasonNote: reason.value,
          autoAccepted: true,
          decidedByUserId: req.userId!,
          decidedAt: new Date(),
        },
      });
      await prisma.changeProposal.delete({ where: { id: proposal.id } });
      const event = buildChangeAcceptedEvent({
        actorUserId: req.userId!,
        familyTreeId: req.params.treeId,
        proposalId: proposal.id,
        targetType,
      });
      await appendEvent(event.type, event.actorUserId, event.familyTreeId, event.payload);
      return res.status(201).json({ proposal: { ...formatChangeProposal(proposal), state: 'accepted' }, autoAccepted: true });
    }

    const proposal = await prisma.changeProposal.create({
      data: {
        familyTreeId: req.params.treeId,
        proposerUserId: req.userId!,
        targetType,
        targetId,
        beforeJson,
        afterJson: canonicalAfter,
        state: 'pending',
        reasonNote: reason.value,
      },
    });
    // Fact first, then the projection: notify the tree's active owners.
    const event = buildChangeProposedEvent({
      actorUserId: req.userId!,
      familyTreeId: req.params.treeId,
      proposalId: proposal.id,
      targetType,
    });
    await appendEvent(event.type, event.actorUserId, event.familyTreeId, event.payload);
    const owners = await activeTreeOwnerIds(req.params.treeId, req.userId!);
    const drafts = projectChangeNotifications(event, { treeOwners: owners, proposerUserId: req.userId! });
    if (drafts.length > 0) {
      await prisma.notification.createMany({ data: drafts });
    }
    res.status(201).json({ proposal: formatChangeProposal(proposal) });
  } catch (e) {
    res.status(500).json({ code: 'CHANGE_PROPOSAL_ERROR', message: (e as Error).message });
  }
});

app.get('/api/v1/trees/:treeId/change-proposals', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    // Viewing the queue needs membership; the shape of the answer encodes
    // the role: owners review everything, editors track their own, viewers
    // get an honest 403 because there is nothing for them to act on.
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    if (guard.role === 'viewer') {
      return res.status(403).json({ code: 'FORBIDDEN_TREE', message: 'Viewers cannot list change proposals' });
    }
    const where =
      guard.role === 'owner'
        ? { familyTreeId: req.params.treeId }
        : { familyTreeId: req.params.treeId, proposerUserId: req.userId! };
    const proposals = await prisma.changeProposal.findMany({ where, orderBy: { createdAt: 'desc' } });
    res.json({ role: guard.role, proposals: proposals.map(formatChangeProposal) });
  } catch (e) {
    res.status(500).json({ code: 'CHANGE_PROPOSAL_ERROR', message: (e as Error).message });
  }
});

/** Shared pre-flight for the three decide endpoints. */
async function loadDecidableProposal(
  proposalId: string,
): Promise<{ proposal: ChangeProposal } | { statusCode: number; code: string; message: string }> {
  const proposal = await prisma.changeProposal.findUnique({ where: { id: proposalId } });
  if (!proposal) {
    return { statusCode: 404, code: 'CHANGE_PROPOSAL_NOT_FOUND', message: 'Proposal not found (accepted proposals are consumed and no longer listed)' };
  }
  return { proposal };
}

app.post('/api/v1/change-proposals/:id/accept', requireAuth, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const loaded = await loadDecidableProposal(req.params.id);
    if (!('proposal' in loaded)) {
      return res.status(loaded.statusCode).json({ code: loaded.code, message: loaded.message });
    }
    const proposal = loaded.proposal;
    const guard = await guardTreeOwner(req.userId!, proposal.familyTreeId);
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });

    const review = reviewChangeDecision({ state: proposal.state as 'pending' | 'rejected' | 'distinct', deciderIsTreeOwner: guard.ok, action: 'accept' });
    if (!review.allowed) {
      return res.status(409).json({ code: review.code, message: 'This proposal has already been decided and is closed' });
    }

    // Consume the row and apply the content in one commit: the updateMany
    // carries the state precondition, so two racing owners cannot both
    // accept (exactly one wins the row, the loser reads a clean 404).
    const consumed = await prisma.changeProposal.deleteMany({ where: { id: proposal.id, state: 'pending' } });
    if (consumed.count === 0) {
      return res.status(409).json({ code: 'CHANGE_ALREADY_DECIDED', message: 'This proposal has already been decided and is closed' });
    }
    const applied = await applyProposalToLiveRecord(proposal.targetType as ChangeTargetType, proposal.targetId, proposal.afterJson);
    if (!applied.ok) {
      // The gate stays honest: the row is gone, the live record did not
      // move, and the caller learns exactly which one failed.
      return res.status(applied.statusCode).json({ code: applied.code, message: applied.message });
    }

    const event = buildChangeAcceptedEvent({
      actorUserId: req.userId!,
      familyTreeId: proposal.familyTreeId,
      proposalId: proposal.id,
      targetType: proposal.targetType as ChangeTargetType,
    });
    await appendEvent(event.type, event.actorUserId, event.familyTreeId, event.payload);
    const drafts = projectChangeNotifications(event, {
      treeOwners: [],
      proposerUserId: proposal.proposerUserId,
    });
    if (drafts.length > 0) {
      await prisma.notification.createMany({ data: drafts });
    }
    res.json({ accepted: proposal.id });
  } catch (e) {
    res.status(500).json({ code: 'CHANGE_PROPOSAL_ERROR', message: (e as Error).message });
  }
});

app.post('/api/v1/change-proposals/:id/reject', requireAuth, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const loaded = await loadDecidableProposal(req.params.id);
    if (!('proposal' in loaded)) {
      return res.status(loaded.statusCode).json({ code: loaded.code, message: loaded.message });
    }
    const proposal = loaded.proposal;
    const guard = await guardTreeOwner(req.userId!, proposal.familyTreeId);
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });

    const { decisionNote } = req.body ?? {};
    const note = validateDecisionNote(decisionNote);
    if (!note.ok) return res.status(400).json({ code: 'VALIDATION_ERROR', message: note.reason });
    if (note.value === '') {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'decisionNote is required when rejecting a proposal' });
    }

    const review = reviewChangeDecision({ state: proposal.state as 'pending' | 'rejected' | 'distinct', deciderIsTreeOwner: guard.ok, action: 'reject' });
    if (!review.allowed) {
      return res.status(409).json({ code: review.code, message: 'This proposal has already been decided and is closed' });
    }

    const updated = await prisma.changeProposal.updateMany({
      where: { id: proposal.id, state: 'pending' },
      data: { state: 'rejected', decidedByUserId: req.userId!, decidedAt: new Date(), decisionNote: note.value },
    });
    if (updated.count === 0) {
      return res.status(409).json({ code: 'CHANGE_ALREADY_DECIDED', message: 'This proposal has already been decided and is closed' });
    }

    const event = buildChangeRejectedEvent({
      actorUserId: req.userId!,
      familyTreeId: proposal.familyTreeId,
      proposalId: proposal.id,
      targetType: proposal.targetType as ChangeTargetType,
    });
    await appendEvent(event.type, event.actorUserId, event.familyTreeId, event.payload);
    const drafts = projectChangeNotifications(event, {
      treeOwners: [],
      proposerUserId: proposal.proposerUserId,
    });
    if (drafts.length > 0) {
      await prisma.notification.createMany({ data: drafts });
    }
    const decided = await prisma.changeProposal.findUnique({ where: { id: proposal.id } });
    res.json({ proposal: decided === null ? null : formatChangeProposal(decided) });
  } catch (e) {
    res.status(500).json({ code: 'CHANGE_PROPOSAL_ERROR', message: (e as Error).message });
  }
});

app.post('/api/v1/change-proposals/:id/distinct', requireAuth, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const loaded = await loadDecidableProposal(req.params.id);
    if (!('proposal' in loaded)) {
      return res.status(loaded.statusCode).json({ code: loaded.code, message: loaded.message });
    }
    const proposal = loaded.proposal;
    const guard = await guardTreeOwner(req.userId!, proposal.familyTreeId);
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });

    // A distinct verdict is its own explanation; a note may refine it but
    // the state itself is the permanent message to future proposers.
    const { decisionNote } = req.body ?? {};
    const note = validateDecisionNote(decisionNote);
    if (!note.ok) return res.status(400).json({ code: 'VALIDATION_ERROR', message: note.reason });

    const review = reviewChangeDecision({ state: proposal.state as 'pending' | 'rejected' | 'distinct', deciderIsTreeOwner: guard.ok, action: 'distinct' });
    if (!review.allowed) {
      return res.status(409).json({ code: review.code, message: 'This proposal has already been decided and is closed' });
    }

    const updated = await prisma.changeProposal.updateMany({
      where: { id: proposal.id, state: 'pending' },
      data: { state: 'distinct', decidedByUserId: req.userId!, decidedAt: new Date(), decisionNote: note.value === '' ? null : note.value },
    });
    if (updated.count === 0) {
      return res.status(409).json({ code: 'CHANGE_ALREADY_DECIDED', message: 'This proposal has already been decided and is closed' });
    }
    // No event: the vocabulary ships exactly three change facts and
    // "marked distinct" is a table-level fence, not an audited transition.
    const decided = await prisma.changeProposal.findUnique({ where: { id: proposal.id } });
    res.json({ proposal: decided === null ? null : formatChangeProposal(decided) });
  } catch (e) {
    res.status(500).json({ code: 'CHANGE_PROPOSAL_ERROR', message: (e as Error).message });
  }
});

// ─── Family Trees (per-tree scoped, P2-3 AC-6) ────────────
//
// Every route below is guarded by the ADR 0002 matrix through
// guardTreeAction: read needs any tree role, writes need editor or owner,
// destructive writes and administration need owner. Violations answer
// 403 FORBIDDEN_TREE; unknown trees answer 404.

app.get('/api/v1/trees', requireAuth, async (_req: AuthenticatedRequest, res) => {
  try {
    // An active installation owner sees every tree (ADR 0002); everyone
    // else sees exactly the trees they hold a TreeMember row on. Either
    // way each row carries the caller's role on that tree (P2-5).
    const user = await prisma.user.findUnique({ where: { id: _req.userId! }, select: { role: true } });
    const memberships = await prisma.treeMember.findMany({
      where: { userId: _req.userId! },
      select: { treeId: true, role: true },
    });
    const roleByTree = new Map(memberships.map((m) => [m.treeId, m.role as TreeRole]));
    const fallback: TreeRole | null = user !== null && user.role === 'owner' ? 'owner' : null;
    if (user !== null && user.role === 'owner') {
      const trees = await withComputedTreeCounts(await prisma.familyTree.findMany({ orderBy: { createdAt: 'desc' } }));
      return res.json(trees.map((t) => formatTree(t, roleByTree.get(t.id) ?? fallback)));
    }
    const trees = await withComputedTreeCounts(await prisma.familyTree.findMany({
      where: { id: { in: memberships.map((m) => m.treeId) } },
      orderBy: { createdAt: 'desc' },
    }));
    res.json(trees.map((t) => formatTree(t, roleByTree.get(t.id) ?? fallback)));
  } catch (e) {
    res.status(500).json({ code: 'TREE_ERROR', message: (e as Error).message });
  }
});

app.get('/api/v1/trees/:id', requireAuth, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.id, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const t = await prisma.familyTree.findUnique({ where: { id: req.params.id } });
    if (!t) return res.status(404).json({ code: 'NOT_FOUND', message: 'Tree not found' });
    const [counted] = await withComputedTreeCounts([t]);
    res.json(formatTree(counted, guard.role));
  } catch (e) {
    res.status(500).json({ code: 'TREE_ERROR', message: (e as Error).message });
  }
});

app.post('/api/v1/trees', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { name, description } = req.body ?? {};
    if (!name || typeof name !== 'string') {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'name is required' });
    }
    // The creator is born tree owner: one transaction, two rows, so a tree
    // without an owner row can never exist (ADR 0004).
    const t = await prisma.$transaction(async (tx) => {
      const tree = await tx.familyTree.create({ data: { name, description } });
      await tx.treeMember.create({ data: { treeId: tree.id, userId: req.userId!, role: 'owner' } });
      return tree;
    });
    res.status(201).json(formatTree(t, 'owner'));
  } catch (e) {
    res.status(500).json({ code: 'TREE_ERROR', message: (e as Error).message });
  }
});

app.put('/api/v1/trees/:id', requireAuth, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.id, 'update_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const { name, description } = req.body ?? {};
    const t = await prisma.familyTree.update({
      where: { id: req.params.id },
      data: { name, description },
    });
    // update_tree is owner-only in the matrix, so the caller's role here
    // is always owner.
    res.json(formatTree(t, 'owner'));
  } catch (e) {
    res.status(500).json({ code: 'TREE_ERROR', message: (e as Error).message });
  }
});

app.delete('/api/v1/trees/:id', requireAuth, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.id, 'delete_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    await prisma.familyTree.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (e) {
    res.status(500).json({ code: 'TREE_ERROR', message: (e as Error).message });
  }
});

// ─── Tree membership management (P2-3 AC-6) ───────────────
//
// Owner-only surface: who holds which role on one tree. Role changes and
// removals pass TREE_LAST_OWNER_GUARD: a tree must never lose its only
// active owner account, otherwise it could not be administered anymore.

function formatTreeMembership(membership: TreeMember, user: { id: string; email: string; name: string; status: string }) {
  return {
    id: membership.id,
    treeId: membership.treeId,
    userId: membership.userId,
    role: membership.role,
    email: user.email,
    name: user.name,
    userStatus: user.status,
    createdAt: membership.createdAt.toISOString(),
  };
}

app.get('/api/v1/trees/:treeId/membership', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'manage_membership');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const rows = await prisma.treeMember.findMany({
      where: { treeId: req.params.treeId },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { id: true, email: true, name: true, status: true } } },
    });
    res.json({ members: rows.map((row) => formatTreeMembership(row, row.user)) });
  } catch (e) {
    res.status(500).json({ code: 'MEMBERSHIP_ERROR', message: (e as Error).message });
  }
});

app.put(
  '/api/v1/trees/:treeId/membership/:memberId',
  requireAuth,
  async (req: AuthenticatedRequest<{ treeId: string; memberId: string }>, res) => {
    try {
      const guard = await guardTreeAction(req.userId!, req.params.treeId, 'manage_membership');
      if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
      const { role } = req.body ?? {};
      if (!isTreeRole(role)) {
        return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'role must be "owner", "editor", or "viewer"' });
      }
      const membership = await prisma.treeMember.findUnique({ where: { id: req.params.memberId } });
      if (!membership || membership.treeId !== req.params.treeId) {
        return res.status(404).json({ code: 'MEMBERSHIP_NOT_FOUND', message: 'Tree membership not found' });
      }
      const otherActiveTreeOwnerCount = await prisma.treeMember.count({
        where: {
          treeId: req.params.treeId,
          role: 'owner',
          id: { not: membership.id },
          user: { status: 'active' },
        },
      });
      const decision = reviewTreeMembershipChange({
        targetTreeRole: membership.role as TreeRole,
        nextTreeRole: role,
        otherActiveTreeOwnerCount,
      });
      if (!decision.allowed) {
        return res.status(409).json({
          code: decision.code,
          message: 'Cannot demote the last active owner of this tree. Promote another member first.',
        });
      }
      const updated = await prisma.treeMember.update({
        where: { id: membership.id },
        data: { role },
        include: { user: { select: { id: true, email: true, name: true, status: true } } },
      });
      res.json({ membership: formatTreeMembership(updated, updated.user) });
    } catch (e) {
      res.status(500).json({ code: 'MEMBERSHIP_ERROR', message: (e as Error).message });
    }
  },
);

app.delete(
  '/api/v1/trees/:treeId/membership/:memberId',
  requireAuth,
  async (req: AuthenticatedRequest<{ treeId: string; memberId: string }>, res) => {
    try {
      const guard = await guardTreeAction(req.userId!, req.params.treeId, 'manage_membership');
      if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
      const membership = await prisma.treeMember.findUnique({ where: { id: req.params.memberId } });
      if (!membership || membership.treeId !== req.params.treeId) {
        return res.status(404).json({ code: 'MEMBERSHIP_NOT_FOUND', message: 'Tree membership not found' });
      }
      const otherActiveTreeOwnerCount = await prisma.treeMember.count({
        where: {
          treeId: req.params.treeId,
          role: 'owner',
          id: { not: membership.id },
          user: { status: 'active' },
        },
      });
      const decision = reviewTreeMembershipChange({
        targetTreeRole: membership.role as TreeRole,
        nextTreeRole: null,
        otherActiveTreeOwnerCount,
      });
      if (!decision.allowed) {
        return res.status(409).json({
          code: decision.code,
          message: 'Cannot remove the last active owner of this tree. Promote another member first.',
        });
      }
      await prisma.treeMember.delete({ where: { id: membership.id } });
      res.status(204).send();
    } catch (e) {
      res.status(500).json({ code: 'MEMBERSHIP_ERROR', message: (e as Error).message });
    }
  },
);

// ─── Family Members (per-tree scoped, P2-3 AC-6) ──────────

app.get('/api/v1/trees/:treeId/members', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    // v401: server-side member search and filters. All query params are
    // optional; without params the response behavior is identical to before
    // v401 (backward compatible). An invalid param value is rejected with 422
    // following the duplicates v388 route pattern.
    const qRaw = req.query['q'];
    const livingRaw = req.query['living'];
    const margaRaw = req.query['marga'];
    const sortRaw = req.query['sort'];
    if (qRaw !== undefined && typeof qRaw !== 'string') {
      return res.status(422).json({ code: 'INVALID_Q', message: 'q must be a string' });
    }
    if (livingRaw !== undefined && livingRaw !== 'true' && livingRaw !== 'false') {
      return res.status(422).json({ code: 'INVALID_LIVING', message: 'living must be true or false' });
    }
    if (margaRaw !== undefined && typeof margaRaw !== 'string') {
      return res.status(422).json({ code: 'INVALID_MARGA', message: 'marga must be a string' });
    }
    if (sortRaw !== undefined && sortRaw !== 'name') {
      return res.status(422).json({ code: 'INVALID_SORT', message: 'sort only supports name' });
    }
    // Filter at the database level (where findMany), not in memory. q is a
    // substring over first and last name: the single name column holds the
    // full name, and contains maps to SQLite's case-insensitive ASCII LIKE
    // so any token is covered. marga is an exact match on the marga column.
    // living follows the existing age definition (isAlive boolean, living
    // candidate = isAlive true, oldest-living v301 pattern).
    const q = typeof qRaw === 'string' ? qRaw.trim() : undefined;
    const where: Prisma.FamilyMemberWhereInput = { treeId: req.params.treeId };
    if (q !== undefined && q.length > 0) where.name = { contains: q };
    if (livingRaw !== undefined) where.isAlive = livingRaw === 'true';
    if (typeof margaRaw === 'string') where.marga = { equals: margaRaw };
    // Privacy read wiring v261-i: viewer-relationship-based redaction (gap 3).
    // The viewer is identified by comparing User.email against
    // FamilyMember.email; the viewer-target relation comes from FamilyRelationship.
    const [members, relationships, viewer] = await Promise.all([
      prisma.familyMember.findMany({ where, orderBy: { generation: 'asc' } }),
      prisma.familyRelationship.findMany({ where: { treeId: req.params.treeId } }),
      prisma.user.findUnique({ where: { id: req.userId! }, select: { email: true } }),
    ]);
    // v401 AC sort=name: simple deterministic locale-aware order,
    // localeCompare id with a lexicographic id tie-break. Sorted in memory
    // after the query because SQLite provides no locale-id collation; the
    // filter stays fully at the database level. Without sort, the result order
    // stays orderBy generation asc as before v401.
    if (sortRaw === 'name') {
      members.sort((a, b) => {
        const byName = a.name.localeCompare(b.name, 'id');
        if (byName !== 0) return byName;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      });
    }
    const viewerRelationInput = {
      viewerEmail: viewer?.email ?? null,
      members: members.map((m) => ({ id: m.id, email: m.email })),
      relationships: relationships.map((r) => ({ memberId: r.memberId, relatedId: r.relatedId, type: r.type })),
    };
    // Relationship-based redaction applies only to the viewer role. Owner/editor
    // manage the tree so they must see the full list (ADR 0002); previously they
    // were filtered too, so a tree with members lacking privacyStatus (for
    // example from onboarding templates) looked empty to its own owner.
    const privileged = guard.role === 'owner' || guard.role === 'editor';
    const visible = members
      .map((m) => {
        // v423-ac2a: RESN read enforcement fail-closed (CONFIDENTIAL and
        // LOCKED plus unknown tokens do not appear in the list), which
        // applies to all roles, including owner.
        if (isResnHidden({ resnVerbatim: m.resnVerbatim })) return null;
        if (privileged) return formatMember(m);
        const relation = resolveViewerRelation({ ...viewerRelationInput, targetMemberId: m.id });
        const minimal = {
          id: m.id,
          treeId: m.treeId,
          name: m.name,
          isAlive: m.isAlive,
          privacyStatus: m.privacyStatus,
          generation: m.generation,
          gender: m.gender,
        };
        const decision = applyMemberVisibility(minimal, relation);
        if (decision === null) return null;
        // 'full' returns the input object as is (same reference): the full
        // response uses the complete formatMember per the contract.
        return decision === minimal ? formatMember(m) : decision;
      })
      .filter((m) => m !== null);
    res.json(visible);
  } catch (e) {
    res.status(500).json({ code: 'MEMBER_ERROR', message: (e as Error).message });
  }
});

// ─── Duplicate candidates on member entry (v388, read-only) ─
//
// GET /api/v1/trees/:treeId/members/duplicates compares one candidate
// member (required name query; optional birthDate and marga) against the
// existing tree members through the pure module src/lib/dedup/duplicateDetector.ts.
// Exactly the reminders/upcoming v387 route pattern: guardTreeAction for 403
// non-members (without WWW-Authenticate), requireAuthStatsLiving so the 401 on
// this path carries a Bearer challenge. Response { candidates }.
app.get('/api/v1/trees/:treeId/members/duplicates', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const rawName = req.query['name'];
    if (typeof rawName !== 'string' || rawName.trim().length === 0) {
      return res.status(422).json({ code: 'INVALID_NAME', message: 'name query is required' });
    }
    const rawBirthDate = req.query['birthDate'];
    const rawMarga = req.query['marga'];
    if (rawBirthDate !== undefined && typeof rawBirthDate !== 'string') {
      return res.status(422).json({ code: 'INVALID_BIRTH_DATE', message: 'birthDate must be a string' });
    }
    if (rawMarga !== undefined && typeof rawMarga !== 'string') {
      return res.status(422).json({ code: 'INVALID_MARGA', message: 'marga must be a string' });
    }
    const members = await prisma.familyMember.findMany({
      where: { treeId: req.params.treeId },
      select: { id: true, name: true, nickname: true, marga: true, birthDate: true, gender: true },
    });
    const candidates = findDuplicateCandidates(
      { name: rawName, birthDate: rawBirthDate ?? null, marga: rawMarga ?? null },
      members.map((m) => ({
        id: m.id,
        name: m.name,
        nickname: m.nickname,
        marga: m.marga,
        // Prisma DateTime -> 'YYYY-MM-DD'; the dedup module uses
        // birthDate.match(), so a raw Date would throw.
        birthDate: isoDateOnly(m.birthDate),
        gender: m.gender,
      })),
    );
    res.json({ candidates });
  } catch (e) {
    res.status(500).json({ code: 'DUPLICATES_ERROR', message: (e as Error).message });
  }
});

// ─── Guided member merge (v390 phase 1) ───────────────────
//
// POST /api/v1/trees/:treeId/members/:memberId/merge merges a duplicate
// member (`memberId`) into the primary member (`body.targetId`) in one
// transaction: relationships are rewired with canonical dedup, facts are
// reassigned without overwriting, the duplicate is marked mergedIntoId +
// mergedAt without deleting the row (audit trail). Guard pattern v275: 401
// Bearer challenge via requireAuthStatsLiving, 403 FORBIDDEN_TREE via
// guardTreeAction 'manage_tree' equivalent to edit (owner/editor). 422
// { code, message } per case; 404 tree or member. confirmName must match
// the primary name (misclick lock).
app.post('/api/v1/trees/:treeId/members/:memberId/merge', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string; memberId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'edit_member');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const bodyTarget = (req.body as { targetId?: unknown; confirmName?: unknown }) ?? {};
    const targetId = typeof bodyTarget.targetId === 'string' ? bodyTarget.targetId : '';
    const confirmName = typeof bodyTarget.confirmName === 'string' ? bodyTarget.confirmName.trim() : '';
    if (targetId.length === 0) {
      return res.status(422).json({ code: 'INVALID_TARGET', message: 'targetId is required' });
    }
    if (confirmName.length === 0) {
      return res.status(422).json({ code: 'INVALID_CONFIRM_NAME', message: 'confirmName is required' });
    }
    const duplicateId = req.params.memberId;
    if (duplicateId === targetId) {
      return res.status(422).json({ code: 'MERGE_SELF', message: 'Cannot merge a member into itself' });
    }
    const [duplicate, primary] = await Promise.all([
      prisma.familyMember.findUnique({ where: { id: duplicateId } }),
      prisma.familyMember.findUnique({ where: { id: targetId } }),
    ]);
    if (!duplicate || duplicate.treeId !== req.params.treeId) {
      return res.status(404).json({ code: 'NOT_FOUND', message: 'Duplicate member not found in this tree' });
    }
    if (!primary || primary.treeId !== req.params.treeId) {
      return res.status(404).json({ code: 'NOT_FOUND', message: 'Target member not found in this tree' });
    }
    if (primary.name !== confirmName) {
      return res.status(422).json({ code: 'CONFIRM_NAME_MISMATCH', message: 'confirmName does not match the target member name' });
    }
    if (duplicate.mergedIntoId !== null || primary.mergedIntoId !== null) {
      return res.status(422).json({ code: 'ALREADY_MERGED', message: 'One of the members is already merged' });
    }
    const rels = await prisma.familyRelationship.findMany({
      where: { treeId: req.params.treeId },
      // treeId is selected too because the merge journal stores a snapshot of
      // the complete relationship row (v391) to recreate on un-merge.
      select: { id: true, memberId: true, relatedId: true, type: true, treeId: true },
    });
    if (isParentChildConnected(primary.id, duplicate.id, rels)) {
      return res.status(422).json({ code: 'MERGE_CYCLE', message: 'Merge would create a parent-child cycle' });
    }
    const plan = planRelationshipRewire(duplicate.id, primary.id, rels);
    const dupEvents = await prisma.genealogyEvent.findMany({
      where: { memberId: duplicate.id },
      select: { id: true, memberId: true, type: true },
    });
    const eventIds = planEventReassign(dupEvents);
    // LifeEvent (v380 entity) rows of the duplicate are reassigned too: without
    // overwriting existing values, events of the same type both stay
    // alive on the primary side (GOAL v390 contract).
    const dupLifeEvents = await prisma.lifeEvent.findMany({
      where: { memberId: duplicate.id },
      select: { id: true },
    });
    // v392: merge risk assessment from the plan counts. A small merge
    // (ALLOW) runs as before; a risky merge is NOT executed and enters the
    // approval queue of another owner/editor (PENDING row).
    const risk = assessMergeRisk({
      rewireCount: plan.rewire.length,
      deleteCount: plan.delete.length,
      movedFactCount: eventIds.length + dupLifeEvents.length,
      bothGenerationsConnected:
        isGenerationConnected(primary.id, rels) && isGenerationConnected(duplicate.id, rels),
    });
    if (risk.needsApproval) {
      const nowApproval = new Date();
      const approval = await prisma.mergeApproval.create({
        data: {
          treeId: req.params.treeId,
          primaryId: primary.id,
          duplicateId: duplicate.id,
          reasons: risk.reasons as unknown as Prisma.InputJsonValue,
          planStats: {
            rewireCount: risk.stats.rewireCount,
            deleteCount: risk.stats.deleteCount,
            factsCount: risk.stats.movedFactCount,
            generationsConnected: risk.stats.bothGenerationsConnected,
          } as unknown as Prisma.InputJsonValue,
          status: 'PENDING',
          requesterId: req.userId!,
          expiresAt: new Date(nowApproval.getTime() + 7 * 24 * 60 * 60 * 1000),
        },
      });
      return res.status(202).json({
        approvalId: approval.id,
        status: 'PENDING',
        reasons: risk.reasons,
      });
    }
    const now = new Date();
    // map relation ids to their original rows to decide which side to update.
    const relById = new Map(rels.map((r) => [r.id, r]));
    // v391: the reverse snapshot is built from the merge decision BEFORE
    // execution and written ATOMICALLY in the same transaction (AC2). Rewire
    // entries use the POST-update row contents (the duplicate side points to
    // the primary) so un-merge can verify state before reversing.
    const journalRewire = plan.rewire.map((id) => {
      const r = relById.get(id);
      if (!r) throw new Error(`relation ${id} missing during merge rewire`);
      const side: RewireSide = r.memberId === duplicate.id ? 'memberId' : 'relatedId';
      return {
        rel: {
          id: r.id,
          treeId: r.treeId,
          // POST-update snapshot: the duplicate side points to the primary.
          memberId: side === 'memberId' ? primary.id : r.memberId,
          relatedId: side === 'relatedId' ? primary.id : r.relatedId,
          type: r.type,
        },
        side,
      };
    });
    const journal = buildMergeJournal({
      duplicateId: duplicate.id,
      primary: { id: primary.id, name: primary.name },
      mergedAt: now,
      rewire: journalRewire,
      deleted: plan.delete.map((id) => {
        const r = relById.get(id);
        if (!r) throw new Error(`relation ${id} missing during merge delete`);
        return { id: r.id, treeId: r.treeId, memberId: r.memberId, relatedId: r.relatedId, type: r.type };
      }),
      movedGenealogyEventIds: [...eventIds],
      movedLifeEventIds: dupLifeEvents.map((e) => e.id),
    });
    await prisma.$transaction([
      // rewire: the side pointing to the duplicate is redirected to the primary.
      ...plan.rewire.map((id) => {
        const r = relById.get(id);
        if (!r) throw new Error(`relation ${id} missing during merge rewire`);
        const data = r.memberId === duplicate.id
          ? { memberId: primary.id }
          : { relatedId: primary.id };
        return prisma.familyRelationship.update({ where: { id }, data });
      }),
      // duplicate rows and internal merge edges are deleted.
      ...plan.delete.map((id) => prisma.familyRelationship.delete({ where: { id } })),
      // GED facts and duplicate LifeEvents are reassigned to the primary.
      ...eventIds.map((id) =>
        prisma.genealogyEvent.update({ where: { id }, data: { memberId: primary.id } }),
      ),
      ...dupLifeEvents.map((e) =>
        prisma.lifeEvent.update({ where: { id: e.id }, data: { memberId: primary.id } }),
      ),
      // audit trail: the duplicate is marked, the row stays alive. v391: the merge
      // journal participates here so the merge and journal are atomic (AC2).
      prisma.familyMember.update({
        where: { id: duplicate.id },
        data: { mergedIntoId: primary.id, mergedAt: now, mergeJournal: journal as unknown as Prisma.InputJsonValue },
      }),
    ]);
    return res.json({ merged: true, primaryId: primary.id });
  } catch (e) {
    res.status(500).json({ code: 'MERGE_ERROR', message: (e as Error).message });
  }
});

// POST /api/v1/trees/:treeId/members/:memberId/unmerge reverses a merge
// from the journal (v391 Un-Merge via Merge Journal phase 1). Un-merge reverses
// the journal EXACTLY: rewire back to the original side, deleted relations
// are recreated with the original data, facts move back to the duplicate, and
// the audit columns are cleared. All in one transaction with a full rollback
// if any step fails. A pre-v391 merge without a journal is rejected with a
// clear message (AC4): accurate undo is impossible without a reverse snapshot.
app.post('/api/v1/trees/:treeId/members/:memberId/unmerge', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string; memberId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'edit_member');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const duplicateId = req.params.memberId;
    const duplicate = await prisma.familyMember.findUnique({ where: { id: duplicateId } });
    if (!duplicate || duplicate.treeId !== req.params.treeId) {
      return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found in this tree' });
    }
    if (duplicate.mergedIntoId === null || duplicate.mergedAt === null) {
      return res.status(422).json({ code: 'NOT_MERGED', message: 'This member is not merged' });
    }
    const journalRaw = duplicate.mergeJournal as unknown;
    if (journalRaw === null || journalRaw === undefined) {
      return res.status(422).json({ code: 'NO_MERGE_JOURNAL', message: 'Merge made before the merge journal exists cannot be undone' });
    }
    const primary = await prisma.familyMember.findUnique({ where: { id: duplicate.mergedIntoId } });
    if (!primary || primary.treeId !== req.params.treeId) {
      return res.status(422).json({ code: 'PRIMARY_MISSING', message: 'Primary member of the merge no longer exists in this tree' });
    }
    if (primary.mergedIntoId !== null) {
      return res.status(422).json({ code: 'PRIMARY_MERGED', message: 'Primary member is itself merged; resolve that merge first' });
    }
    const journal = journalRaw as MergeJournal;
    const rels = await prisma.familyRelationship.findMany({
      where: { treeId: req.params.treeId },
      select: { id: true, memberId: true, relatedId: true, type: true },
    });
    const primaryGenealogyEvents = await prisma.genealogyEvent.findMany({
      where: { memberId: primary.id },
      select: { id: true },
    });
    const primaryLifeEvents = await prisma.lifeEvent.findMany({
      where: { memberId: primary.id },
      select: { id: true },
    });
    const plan = planUnmerge({
      journal,
      duplicateId,
      currentPrimaryId: primary.id,
      rels,
      currentGenealogyEventIds: primaryGenealogyEvents.map((e) => e.id),
      currentLifeEventIds: primaryLifeEvents.map((e) => e.id),
    });
    if (!plan.ok) {
      return res.status(422).json({ code: 'JOURNAL_MISMATCH', message: 'Current data no longer matches the merge journal; undo rejected for safety' });
    }
    const deletedById = new Map(journal.deleted.map((d) => [d.id, d]));
    await prisma.$transaction([
      ...plan.ops.map((op) => {
        if (op.kind === 'rewireBack') {
          const data = op.side === 'memberId'
            ? { memberId: op.duplicateId }
            : { relatedId: op.duplicateId };
          return prisma.familyRelationship.update({ where: { id: op.relationId }, data });
        }
        if (op.kind === 'deleteRecreated') {
          const d = deletedById.get(op.relationId);
          if (!d) throw new Error(`deleted relation ${op.relationId} missing from journal`);
          return prisma.familyRelationship.create({
            data: { id: d.id, treeId: d.treeId, memberId: d.memberId, relatedId: d.relatedId, type: d.type },
          });
        }
        if (op.kind === 'moveBackGenealogyEvent') {
          return prisma.genealogyEvent.update({ where: { id: op.eventId }, data: { memberId: op.duplicateId } });
        }
        if (op.kind === 'moveBackLifeEvent') {
          return prisma.lifeEvent.update({ where: { id: op.eventId }, data: { memberId: op.duplicateId } });
        }
        return prisma.familyMember.update({
          where: { id: op.duplicateId },
          // Nullable Json column: JS null is not a valid JSON value for
          // Prisma, so use DbNull (SQL NULL) so the row returns to the
          // pre-merge state and the NO_MERGE_JOURNAL check stays correct.
          data: { mergedIntoId: null, mergedAt: null, mergeJournal: Prisma.DbNull },
        });
      }),
    ]);
    return res.json({ unmerged: true, duplicateId });
  } catch (e) {
    res.status(500).json({ code: 'UNMERGE_ERROR', message: (e as Error).message });
  }
});

// ─── Merge approval decision (v392 phase 1) ───────────────
//
// POST .../merge-approvals/:approvalId/approve and /reject: the decision
// owner is an owner/editor role DIFFERENT from the requester (self-approval
// guard 422). Approve recomputes the plan from current data; data that
// shifted since the request is rejected with 422 PLAN_MISMATCH so an
// approval of the old condition is never executed against the new one.
// Merge execution + journal + EXECUTED status live in ONE transaction
// (atomic, merge route v390/v391 pattern).

/**
 * Load an approval and validate tree ownership. 404 when the approval does
 * not belong to this tree; the caller checks the tree guard before this function.
 */
async function loadTreeApproval(treeId: string, approvalId: string) {
  const approval = await prisma.mergeApproval.findUnique({ where: { id: approvalId } });
  if (!approval || approval.treeId !== treeId) return null;
  return approval;
}

/**
 * Rebuild the merge plan from current data (single source with the merge
 * route): tree relationships, GED events + duplicate LifeEvents. Return null
 * when the member is no longer merge-able (missing or already merged).
 */
async function buildCurrentMergePlan(treeId: string, duplicateId: string, primaryId: string) {
  const [duplicate, primary] = await Promise.all([
    prisma.familyMember.findUnique({ where: { id: duplicateId } }),
    prisma.familyMember.findUnique({ where: { id: primaryId } }),
  ]);
  if (!duplicate || duplicate.treeId !== treeId || duplicate.mergedIntoId !== null) return null;
  if (!primary || primary.treeId !== treeId || primary.mergedIntoId !== null) return null;
  const rels = await prisma.familyRelationship.findMany({
    where: { treeId },
    select: { id: true, memberId: true, relatedId: true, type: true, treeId: true },
  });
  if (isParentChildConnected(primary.id, duplicate.id, rels)) return null;
  const plan = planRelationshipRewire(duplicate.id, primary.id, rels);
  const dupEvents = await prisma.genealogyEvent.findMany({
    where: { memberId: duplicate.id },
    select: { id: true, memberId: true, type: true },
  });
  const eventIds = planEventReassign(dupEvents);
  const dupLifeEvents = await prisma.lifeEvent.findMany({
    where: { memberId: duplicate.id },
    select: { id: true },
  });
  return { duplicate, primary, rels, plan, eventIds, dupLifeEvents };
}

/** Compare the current plan against the stored planStats (numbers + booleans). */
function planMatchesStats(
  stats: { rewireCount: number; deleteCount: number; factsCount: number; generationsConnected: boolean },
  plan: { rewire: string[]; delete: string[] },
  eventIds: string[],
  dupLifeEvents: Array<{ id: string }>,
  rels: Array<{ id: string; memberId: string; relatedId: string; type: string }>,
  duplicateId: string,
  primaryId: string,
): boolean {
  return (
    stats.rewireCount === plan.rewire.length &&
    stats.deleteCount === plan.delete.length &&
    stats.factsCount === eventIds.length + dupLifeEvents.length &&
    stats.generationsConnected ===
      (isGenerationConnected(primaryId, rels) && isGenerationConnected(duplicateId, rels))
  );
}

for (const action of ['approve', 'reject'] as const) {
  app.post(`/api/v1/trees/:treeId/merge-approvals/:approvalId/${action}`, requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string; approvalId: string }>, res) => {
    try {
      const guard = await guardTreeAction(req.userId!, req.params.treeId, 'edit_member');
      if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
      const approval = await loadTreeApproval(req.params.treeId, req.params.approvalId);
      if (!approval) {
        return res.status(404).json({ code: 'NOT_FOUND', message: 'Merge approval not found in this tree' });
      }
      if (approval.requesterId === req.userId) {
        return res.status(422).json({ code: 'CANNOT_APPROVE_OWN_REQUEST', message: 'The requester of a risky merge cannot decide it; ask another owner or editor' });
      }
      if (approval.status !== 'PENDING') {
        return res.status(422).json({ code: 'ALREADY_DECIDED', message: `This merge approval is already decided (${approval.status})` });
      }
      const now = new Date();
      if (now.getTime() > approval.expiresAt.getTime()) {
        await prisma.mergeApproval.update({ where: { id: approval.id }, data: { status: 'EXPIRED' } });
        return res.status(422).json({ code: 'EXPIRED', message: 'This merge approval request has expired; submit the merge again' });
      }
      if (action === 'reject') {
        const updated = await prisma.mergeApproval.update({
          where: { id: approval.id },
          data: { status: 'REJECTED', deciderId: req.userId!, decidedAt: now },
        });
        return res.json({
          approvalId: updated.id,
          status: updated.status,
          deciderId: updated.deciderId,
          decidedAt: updated.decidedAt,
        });
      }
      // approve: recompute the plan from current data, match it against the
      // stored planStats before any execution.
      const current = await buildCurrentMergePlan(req.params.treeId, approval.duplicateId, approval.primaryId);
      if (!current) {
        return res.status(422).json({ code: 'PLAN_MISMATCH', message: 'Current data no longer matches the approved plan; merge the members again' });
      }
      const statsRaw = approval.planStats as unknown;
      const stats = (statsRaw ?? {}) as { rewireCount?: unknown; deleteCount?: unknown; factsCount?: unknown; generationsConnected?: unknown };
      const matches = planMatchesStats(
        {
          rewireCount: typeof stats.rewireCount === 'number' ? stats.rewireCount : -1,
          deleteCount: typeof stats.deleteCount === 'number' ? stats.deleteCount : -1,
          factsCount: typeof stats.factsCount === 'number' ? stats.factsCount : -1,
          generationsConnected: stats.generationsConnected === true,
        },
        current.plan,
        current.eventIds,
        current.dupLifeEvents,
        current.rels,
        approval.duplicateId,
        approval.primaryId,
      );
      if (!matches) {
        return res.status(422).json({ code: 'PLAN_MISMATCH', message: 'Current data no longer matches the approved plan; merge the members again' });
      }
      // Build the merge journal exactly like the v391 merge route, then execute
      // merge + write journal + set EXECUTED status in ONE transaction.
      const duplicate = current.duplicate;
      const primary = current.primary;
      const relById = new Map(current.rels.map((r) => [r.id, r]));
      const nowExec = new Date();
      const journalRewire = current.plan.rewire.map((id) => {
        const r = relById.get(id);
        if (!r) throw new Error(`relation ${id} missing during approval merge rewire`);
        const side: RewireSide = r.memberId === duplicate.id ? 'memberId' : 'relatedId';
        return {
          rel: {
            id: r.id,
            treeId: r.treeId,
            memberId: side === 'memberId' ? primary.id : r.memberId,
            relatedId: side === 'relatedId' ? primary.id : r.relatedId,
            type: r.type,
          },
          side,
        };
      });
      const journal = buildMergeJournal({
        duplicateId: duplicate.id,
        primary: { id: primary.id, name: primary.name },
        mergedAt: nowExec,
        rewire: journalRewire,
        deleted: current.plan.delete.map((id) => {
          const r = relById.get(id);
          if (!r) throw new Error(`relation ${id} missing during approval merge delete`);
          return { id: r.id, treeId: r.treeId, memberId: r.memberId, relatedId: r.relatedId, type: r.type };
        }),
        movedGenealogyEventIds: [...current.eventIds],
        movedLifeEventIds: current.dupLifeEvents.map((e) => e.id),
      });
      const executed = await prisma.$transaction([
        ...current.plan.rewire.map((id) => {
          const r = relById.get(id);
          if (!r) throw new Error(`relation ${id} missing during approval merge rewire`);
          const data = r.memberId === duplicate.id
            ? { memberId: primary.id }
            : { relatedId: primary.id };
          return prisma.familyRelationship.update({ where: { id }, data });
        }),
        ...current.plan.delete.map((id) => prisma.familyRelationship.delete({ where: { id } })),
        ...current.eventIds.map((id) =>
          prisma.genealogyEvent.update({ where: { id }, data: { memberId: primary.id } }),
        ),
        ...current.dupLifeEvents.map((e) =>
          prisma.lifeEvent.update({ where: { id: e.id }, data: { memberId: primary.id } }),
        ),
        prisma.familyMember.update({
          where: { id: duplicate.id },
          data: { mergedIntoId: primary.id, mergedAt: nowExec, mergeJournal: journal as unknown as Prisma.InputJsonValue },
        }),
        prisma.mergeApproval.update({
          where: { id: approval.id },
          data: { status: 'EXECUTED', deciderId: req.userId!, decidedAt: nowExec },
        }),
      ]);
      void executed;
      return res.json({
        approvalId: approval.id,
        status: 'EXECUTED',
        deciderId: req.userId,
        decidedAt: nowExec,
        primaryId: primary.id,
      });
    } catch (e) {
      res.status(500).json({ code: 'MERGE_APPROVAL_ERROR', message: (e as Error).message });
    }
  });
}

// GET the tree approval list for the Dashboard panel (AC6): status filtered
// via query (?status=PENDING); guard edit_member so a viewer cannot
// see the approval queue.
app.get('/api/v1/trees/:treeId/merge-approvals', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'edit_member');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const approvals = await prisma.mergeApproval.findMany({
      where: {
        treeId: req.params.treeId,
        ...(status ? { status } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json({
      approvals: approvals.map((a) => ({
        id: a.id,
        treeId: a.treeId,
        primaryId: a.primaryId,
        duplicateId: a.duplicateId,
        reasons: a.reasons,
        planStats: a.planStats,
        status: a.status,
        requesterId: a.requesterId,
        deciderId: a.deciderId,
        createdAt: a.createdAt,
        decidedAt: a.decidedAt,
        expiresAt: a.expiresAt,
      })),
    });
  } catch (e) {
    res.status(500).json({ code: 'MERGE_APPROVAL_LIST_ERROR', message: (e as Error).message });
  }
});

// ─── Living stats (v268 phase ii, read-only aggregate) ─────
//
// GET /api/v1/trees/:treeId/stats/living returns ONLY aggregate numbers
// computed by the pure module src/lib/stats/living-stats.ts (v267 fase i).
// No per-member fields (id, name, birthDate) are exposed in the body:
// this implements gap 3 privacy for the stats surface. Read-only: no
// writes, no schema change, no new dependency.

// v272 phase i (stats hardening): a dedicated challenge header for this route.
// RFC 9110 requires a 401 to carry WWW-Authenticate. The global requireAuth
// is intentionally left unchanged so every other route stays baseline; this
// local wrapper only watches res.status(401) on the stats/living path and
// adds the header, keeping the repo { code, message } body intact.
function requireAuthStatsLiving(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const originalStatus = res.status.bind(res);
  res.status = function statusWithChallenge(code: number) {
    if (code === 401) res.set('WWW-Authenticate', 'Bearer');
    return originalStatus(code);
  } as typeof res.status;
  requireAuth(req as AuthenticatedRequest, res, next);
}

// ─── Portability JSON export (v402, VISION 2.8 phase 1) ─────
//
// GET /api/v1/trees/:treeId/export/json produces a schema'd JSON document
// (stemmagraph-tree-export/1) via the pure module
// src/lib/portability/treeJsonExport.ts. Privacy gate is the same as the
// GEDCOM path: clean mode (default) reduces living members without shared
// consent; full mode is owner-only (equivalent to family manage_* actions),
// matching the full archive confirmation checkbox in the UI.
// Attachment response with safe headers: nosniff, no-store, no-referrer,
// sanitized filename (a regex strips every character outside A-Za-z0-9-_
// so CRLF and Windows forbidden characters can never slip through; Evidence
// wake-165 MDN/OWASP pattern).
app.get('/api/v1/trees/:treeId/export/json', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    // Optional mode query param: 'clean' (default) or 'full'. Any other
    // value is rejected with 422, the members v401 route pattern. Full mode
    // widens the export contents, so it is owner-only (tree management action).
    const modeRaw = req.query['mode'];
    if (modeRaw !== undefined && modeRaw !== 'clean' && modeRaw !== 'full') {
      return res.status(422).json({ code: 'INVALID_MODE', message: 'mode only supports clean or full' });
    }
    const mode = modeRaw === 'full' ? 'full' : 'clean';
    if (mode === 'full') {
      const role = await resolveTreeRole(req.userId!, req.params.treeId);
      if (role !== 'owner') {
        return res.status(403).json({ code: 'FORBIDDEN_FULL_EXPORT', message: 'full export requires tree owner' });
      }
    }
    const [tree, members, relationships] = await Promise.all([
      prisma.familyTree.findUnique({
        where: { id: req.params.treeId },
        select: { id: true, name: true },
      }),
      prisma.familyMember.findMany({ where: { treeId: req.params.treeId } }),
      prisma.familyRelationship.findMany({ where: { treeId: req.params.treeId } }),
    ]);
    if (!tree) return res.status(404).json({ code: 'NOT_FOUND', message: 'Tree not found' });
    const doc = buildTreeJsonExport({
      // Prisma rows are spread as is (extra columns still flow into the
      // document as before), then overwritten by the canonical
      // FamilyMemberRecord mapping so birthDate becomes 'YYYY-MM-DD' and
      // nullable columns become undefined per the adapters/types contract.
      members: members.map((m) => Object.assign({}, m, toFamilyMemberRecord(m))),
      relationships: relationships.map((r) => ({
        id: r.id,
        treeId: r.treeId,
        memberId: r.memberId,
        relatedId: r.relatedId,
        type: r.type as 'spouse' | 'parent' | 'child' | 'sibling',
      })),
      exportedAt: new Date(),
      privacyMode: mode,
      tree: { id: tree.id, name: tree.name },
    });
    const safeName = (tree.name ?? 'family-tree')
      .trim()
      .replace(/[^a-zA-Z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'family-tree';
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const filename = `${safeName}-${yyyy}${mm}${dd}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    return res.status(200).send(JSON.stringify(doc, null, 2));
  } catch (e) {
    return res.status(500).json({ code: 'EXPORT_JSON_ERROR', message: (e as Error).message });
  }
});

// ─── Portability Photo ZIP export (v403, phase 2) ─────────
//
// GET /api/v1/trees/:treeId/export/photos packs member photos into
// a single ZIP archive through the pure module
// src/lib/portability/photoZipExport.ts. Privacy gate is the same as the
// GEDCOM/GEDZIP/JSON path: clean mode (default) includes only
// photos of the deceased and living members with shared consent; full mode is
// owner-only. The stemmagraph-photo-export/1 manifest is included
// as manifest.json at the archive root, recording the photos sent and
// those skipped honestly (a missing file is not a total failure).
// Safe headers per the v402 pattern: nosniff, no-store, no-referrer, filename
// sanitized by regex. No SSRF: photos are read from the local
// PHOTO_UPLOADS_DIR, with no external URL fetch.
app.get('/api/v1/trees/:treeId/export/photos', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const modeRaw = req.query['mode'];
    if (modeRaw !== undefined && modeRaw !== 'clean' && modeRaw !== 'full') {
      return res.status(422).json({ code: 'INVALID_MODE', message: 'mode only supports clean or full' });
    }
    const mode = modeRaw === 'full' ? 'full' : 'clean';
    if (mode === 'full') {
      const role = await resolveTreeRole(req.userId!, req.params.treeId);
      if (role !== 'owner') {
        return res.status(403).json({ code: 'FORBIDDEN_FULL_EXPORT', message: 'full export requires tree owner' });
      }
    }
    const [tree, members] = await Promise.all([
      prisma.familyTree.findUnique({
        where: { id: req.params.treeId },
        select: { id: true, name: true },
      }),
      prisma.familyMember.findMany({ where: { treeId: req.params.treeId } }),
    ]);
    if (!tree) return res.status(404).json({ code: 'NOT_FOUND', message: 'Tree not found' });

    // AC3: aggregate bound is measured from disk BEFORE zipping. Photo
    // bytes are read from PHOTO_UPLOADS_DIR, then the pure module sums
    // the SELECTED photos (after privacy filtering) and refuses with a
    // structured AGGREGATE_LIMIT result instead of building a giant
    // archive. Missing files are skipped here and recorded honestly in
    // the manifest as file_not_found entries.
    const photos = new Map<string, Uint8Array>();
    // The portability module uses FamilyMemberRecord: birthDate 'YYYY-MM-DD'
    // and nullable columns become undefined, not raw prisma rows.
    const memberAdapterRows = members.map(toFamilyMemberRecord);
    for (const m of memberAdapterRows) {
      const filePath = photoFilePath(m);
      if (filePath === null) continue;
      try {
        photos.set(m.id, new Uint8Array(await fs.promises.readFile(filePath)));
      } catch {
        // leave absent: the pure module records file_not_found
      }
    }

    const result = buildPhotoZipManifest({
      members: memberAdapterRows,
      photos,
      exportedAt: new Date(),
      privacyMode: mode,
      tree: { id: tree.id, name: tree.name },
    });
    if (!result.ok) {
      return res.status(422).json({
        code: result.code,
        message: result.message,
        totalBytes: result.totalBytes,
        limitBytes: result.limitBytes,
      });
    }
    const safeName = (tree.name ?? 'family-tree')
      .trim()
      .replace(/[^a-zA-Z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'family-tree';
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const filename = `${safeName}-${yyyy}${mm}${dd}-photos.zip`;
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    return res.status(200).send(Buffer.from(result.zip));
  } catch (e) {
    return res.status(500).json({ code: 'EXPORT_PHOTOS_ERROR', message: (e as Error).message });
  }
});

app.get('/api/v1/trees/:treeId/stats/living', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const members = await prisma.familyMember.findMany({
      where: { treeId: req.params.treeId },
      select: { birthDate: true, deathDate: true, isAlive: true, generation: true },
    });
    const stats = computeLivingStats(
      members.map((m) => ({
        birthDate: isoDateOnly(m.birthDate),
        deathDate: m.deathDate,
        isAlive: m.isAlive,
        generation: m.generation,
      })),
    );
    const rawLang = req.query['lang'];
    const lang = (typeof rawLang === 'string' && rawLang.length > 0 ? rawLang : (req.headers['accept-language'] ?? '')).toLowerCase();
    const avgLifespanLabel = lang.startsWith('en') ? 'Average age at death' : 'Rata-rata umur saat meninggal';
    // v272 phase i: non-PII aggregate, private cache with 304 revalidation.
    // no-cache forces revalidation on every request; no public, no
    // s-maxage, no positive max-age.
    res.set('Cache-Control', 'private, no-cache');
    // v272 phase i: strong ETag from the payload hash (node:crypto, built into Node).
    // Express 5.2.1 in this repo was proven not to convert If-None-Match
    // into a 304 (empirical check tmp_debug_304), so the comparison is
    // done explicitly here: an identical payload is answered with 304 and no
    // body, per RFC 9110 and the v272 contract AC.
    const body = JSON.stringify({ ...stats, avgLifespanLabel });
    const etag = `"${createHash('sha256').update(body).digest('hex')}"`;
    res.set('ETag', etag);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => t.trim() === etag)) {
      return res.status(304).end();
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  } catch (e) {
    res.status(500).json({ code: 'LIVING_STATS_ERROR', message: (e as Error).message });
  }
});

// ─── Place distribution (v413 phase 1, read-only aggregate) ─────
//
// GET /api/v1/trees/:treeId/stats/distribution returns only
// aggregate numbers from the pure module src/lib/stats/place-distribution.ts.
// K-anonymity k = 3: countries with a count below 3 are dropped, and regions
// per country with a count below 3 are dropped. Living members with
// privacyStatus private are excluded from the aggregation. The body has no
// per-member fields; the auth pattern is exactly the stats/living route above.
app.get('/api/v1/trees/:treeId/stats/distribution', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const members = await prisma.familyMember.findMany({
      where: { treeId: req.params.treeId },
      select: { birthPlace: true, currentLocation: true, isAlive: true, privacyStatus: true },
    });
    const entries = members
      .filter((m) => !(m.isAlive === true && m.privacyStatus === 'private'))
      .map((m) => ({ birthPlace: m.birthPlace, currentLocation: m.currentLocation }));
    const K = 3;
    const distribution = computePlaceDistribution(entries);
    const countries = distribution.countries
      .filter((c) => c.count >= K)
      .map((c) => ({ country: c.country, count: c.count, regions: c.regions.filter((r) => r.count >= K) }));
    res.set('Cache-Control', 'private, no-cache');
    return res.json({ countries, totalWithPlace: distribution.totalWithPlace, excludedNoPlace: distribution.excludedNoPlace });
  } catch (e) {
    return res.status(500).json({ code: 'DISTRIBUTION_STATS_ERROR', message: (e as Error).message });
  }
});

// ─── Upcoming birthdays (v273 phase i, read-only) ─────────
//
// GET /api/v1/trees/:treeId/stats/birthdays/upcoming returns the next
// birthdays among living members, computed by the pure module
// src/lib/stats/upcoming-birthdays.ts. Exactly the stats/living route pattern:
// guardTreeAction for 403 non-members (without WWW-Authenticate),
// requireAuthStatsLiving so the 401 on this path carries a Bearer challenge.
// Optional days query defaults to 30, valid range 1 to 365 inclusive;
// out of range or non-integer is answered 422 with body { code, message }.
app.get('/api/v1/trees/:treeId/stats/birthdays/upcoming', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const rawDays = req.query['days'];
    const days = rawDays === undefined ? 30 : Number(rawDays);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      return res.status(422).json({ code: 'INVALID_DAYS', message: 'days must be an integer between 1 and 365' });
    }
    const members = await prisma.familyMember.findMany({
      where: { treeId: req.params.treeId, isAlive: true },
      select: { id: true, name: true, birthDate: true },
    });
    const entries = computeUpcomingBirthdays(
      members.map((m) => ({ personId: m.id, displayName: m.name, birthDate: isoDateOnly(m.birthDate) })),
      new Date(),
      days,
    );
    // v273 phase i: private cache with 304 revalidation, weak ETag from the
    // payload hash, a matching If-None-Match (with or without the W/ prefix,
    // weak comparison) is answered with 304 and no body per RFC 9110.
    const body = JSON.stringify(entries);
    const etag = `W/"${createHash('sha256').update(body).digest('hex')}"`;
    res.set('Cache-Control', 'private, no-cache');
    res.set('ETag', etag);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => {
      const candidate = t.trim();
      return candidate === etag || candidate === etag.slice(2);
    })) {
      return res.status(304).end();
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  } catch (e) {
    res.status(500).json({ code: 'BIRTHDAYS_ERROR', message: (e as Error).message });
  }
});

// ─── Upcoming wedding anniversaries (v275 phase i, read-only) ─────────
//
// GET /api/v1/trees/:treeId/stats/anniversaries/upcoming returns the next
// wedding anniversaries among living couples, computed by the pure module
// src/lib/stats/upcoming-anniversaries.ts. Exactly the birthdays route pattern:
// guardTreeAction for 403 non-members (without WWW-Authenticate),
// requireAuthStatsLiving so the 401 on this path carries a Bearer challenge.
// Optional days query defaults to 30, valid range 1 to 365 inclusive;
// out of range or non-integer is answered 422 with body { code, message }.
// Data source is LifeEvent MARRIAGE (LifeEvent has no member relation in the
// schema yet): two separate queries, first events with include date, then
// familyMember by ids; no new prisma relation.
app.get('/api/v1/trees/:treeId/stats/anniversaries/upcoming', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const rawDays = req.query['days'];
    const days = rawDays === undefined ? 30 : Number(rawDays);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      return res.status(422).json({ code: 'INVALID_DAYS', message: 'days must be an integer between 1 and 365' });
    }
    const events = await prisma.lifeEvent.findMany({
      where: { treeId: req.params.treeId, eventType: 'MARRIAGE', partnerMemberId: { not: null } },
      include: { date: true },
    });
    const idSet = new Set<string>();
    for (const ev of events) {
      if (ev.memberId) idSet.add(ev.memberId);
      if (ev.partnerMemberId) idSet.add(ev.partnerMemberId);
    }
    const members = idSet.size === 0
      ? []
      : await prisma.familyMember.findMany({ where: { id: { in: Array.from(idSet) } }, select: { id: true, name: true, isAlive: true } });
    const byId = new Map(members.map((m) => [m.id, m]));
    const pairs = new Map<string, { pairId: string; partnerNames: [string, string]; marriageDate: string }>();
    for (const ev of events) {
      if (!ev.partnerMemberId) continue;
      const date = ev.date;
      if (!date || date.dateKind !== 'EXACT') continue;
      if (date.yearStart === null || date.monthStart === null || date.dayStart === null) continue;
      const a = byId.get(ev.memberId);
      const b = byId.get(ev.partnerMemberId);
      if (!a || !a.isAlive || !b || !b.isAlive) continue;
      const marriageDate = `${String(date.yearStart).padStart(4, '0')}-${String(date.monthStart).padStart(2, '0')}-${String(date.dayStart).padStart(2, '0')}`;
      const pairId = [ev.memberId, ev.partnerMemberId].sort().join(':');
      const partnerNames: [string, string] = pairId.split(':')[0] === ev.memberId ? [a.name, b.name] : [b.name, a.name];
      if (!pairs.has(pairId)) pairs.set(pairId, { pairId, partnerNames, marriageDate });
    }
    const entries = computeUpcomingAnniversaries(Array.from(pairs.values()), new Date(), days);
    // v275 phase i: private cache with 304 revalidation, weak ETag from the
    // payload hash, a matching If-None-Match (with or without the W/ prefix,
    // weak comparison) is answered with 304 and no body per RFC 9110.
    const body = JSON.stringify(entries);
    const etag = `W/"${createHash('sha256').update(body).digest('hex')}"`;
    res.set('Cache-Control', 'private, no-cache');
    res.set('ETag', etag);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => {
      const candidate = t.trim();
      return candidate === etag || candidate === etag.slice(2);
    })) {
      return res.status(304).end();
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  } catch (e) {
    res.status(500).json({ code: 'ANNIVERSARIES_ERROR', message: (e as Error).message });
  }
});

// ─── Upcoming reminders (v387, reminder haul, read-only) ─────────────
//
// GET /api/v1/trees/:treeId/reminders/upcoming returns the merged,
// date-sorted reminder list of one tree: birthdays of living members,
// wedding anniversaries of living couples, and haul (death) anniversaries
// of deceased members with an effective haul date (family-set
// haulOverrideDate falling back to deathDate, v393), computed by the pure module
// src/lib/anniversaries/nextAnniversaries.ts. Exactly the anniversaries
// v275 route pattern: guardTreeAction for 403 non-members (without
// WWW-Authenticate), requireAuthStatsLiving so the 401 on this path
// carries a Bearer challenge. Optional days query defaults to 30, valid
// range 1 to 365 inclusive; out of range or non-integer is answered 422
// with body { code, message }.
app.get('/api/v1/trees/:treeId/reminders/upcoming', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const rawDays = req.query['days'];
    const days = rawDays === undefined ? 30 : Number(rawDays);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      return res.status(422).json({ code: 'INVALID_DAYS', message: 'days must be an integer between 1 and 365' });
    }
    // birthDate is a non-nullable DateTime: the old string filter (`not: ''`)
    // made Prisma throw a 500, so that filter was removed.
    const members = await prisma.familyMember.findMany({
      where: { treeId: req.params.treeId, isAlive: true },
      select: { id: true, name: true, birthDate: true },
    });
    // v393: deceased members with an effective haul date (haulOverrideDate
    // when set, otherwise deathDate) also enter the reminder queue.
    const deceased = await prisma.familyMember.findMany({
      where: {
        treeId: req.params.treeId,
        isAlive: false,
        OR: [{ haulOverrideDate: { not: null } }, { deathDate: { not: null } }],
      },
      select: { id: true, name: true, deathDate: true, haulOverrideDate: true },
    });
    const events = await prisma.lifeEvent.findMany({
      where: { treeId: req.params.treeId, eventType: 'MARRIAGE', partnerMemberId: { not: null } },
      include: { date: true },
    });
    const pairIds = new Set<string>();
    for (const ev of events) {
      if (ev.memberId) pairIds.add(ev.memberId);
      if (ev.partnerMemberId) pairIds.add(ev.partnerMemberId);
    }
    const involved = pairIds.size === 0
      ? []
      : await prisma.familyMember.findMany({ where: { id: { in: Array.from(pairIds) } }, select: { id: true, name: true, isAlive: true } });
    const byId = new Map(involved.map((m) => [m.id, m]));
    const items: Parameters<typeof computeNextAnniversaries>[0] = [];
    for (const m of members) {
      items.push({ kind: 'birthday' as const, refId: m.id, displayName: m.name, date: isoDateOnly(m.birthDate) });
    }
    for (const m of deceased) {
      // v393: effective haul date = family override when set, falling back to deathDate.
      const haulDate = m.haulOverrideDate && m.haulOverrideDate !== '' ? m.haulOverrideDate : m.deathDate;
      if (!haulDate) continue;
      items.push({ kind: 'haul' as const, refId: m.id, displayName: m.name, date: haulDate });
    }
    const seenPairs = new Set<string>();
    for (const ev of events) {
      if (!ev.partnerMemberId) continue;
      const date = ev.date;
      if (!date || date.dateKind !== 'EXACT') continue;
      if (date.yearStart === null || date.monthStart === null || date.dayStart === null) continue;
      const a = byId.get(ev.memberId);
      const b = byId.get(ev.partnerMemberId);
      if (!a || !a.isAlive || !b || !b.isAlive) continue;
      const marriageDate = `${String(date.yearStart).padStart(4, '0')}-${String(date.monthStart).padStart(2, '0')}-${String(date.dayStart).padStart(2, '0')}`;
      const pairId = [ev.memberId, ev.partnerMemberId].sort().join(':');
      if (seenPairs.has(pairId)) continue;
      seenPairs.add(pairId);
      const partnerNames: [string, string] = pairId.split(':')[0] === ev.memberId ? [a.name, b.name] : [b.name, a.name];
      items.push({ kind: 'wedding' as const, refId: pairId, displayName: partnerNames.join(' & '), date: marriageDate });
    }
    const entries = computeNextAnniversaries(items, new Date(), days);
    const body = JSON.stringify(entries);
    const etag = `W/"${createHash('sha256').update(body).digest('hex')}"`;
    res.set('Cache-Control', 'private, no-cache');
    res.set('ETag', etag);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => {
      const candidate = t.trim();
      return candidate === etag || candidate === etag.slice(2);
    })) {
      return res.status(304).end();
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  } catch (e) {
    res.status(500).json({ code: 'REMINDERS_ERROR', message: (e as Error).message });
  }
});

// ─── Family calendar ICS feed (v394, phase 1) ───────────
//
// GET /api/v1/trees/:treeId/calendar.ics returns the calendar feed
// (RFC 5545) of one tree: birthdays of living members, wedding anniversaries
// of living couples, and haul (death) anniversaries of deceased members
// (effective date: haulOverrideDate falling back to deathDate), a full
// two-year horizon via computeNextAnniversaries days=730 then assembled by buildIcsFeed.
//
// Auth WITHOUT JWT: calendar clients (Google, Apple) cannot log in.
// Authentication is via a ?token= query matched against FamilyTree.icsFeedToken
// (unique). Since v400 an old token from rotation stays alive briefly
// as icsFeedTokenPrev for a 7 day grace since icsFeedRotatedAt
// (calendar subscriber transition), then dies. A wrong, empty, prev-past-grace,
// or null-column token is answered 404, not 401, so tree existence
// cannot be guessed from the response difference.
// Feed contents are considered private: the token contract guard ensures it
// belongs to this tree (query by treeId + token, not by global token only).
// Cache-Control private, no-cache like the reminders/upcoming precedent,
// with a weak ETag from the payload hash for 304 revalidation.
app.get('/api/v1/trees/:treeId/calendar.ics', async (req: express.Request<{ treeId: string }>, res) => {
  res.setHeader('Referrer-Policy', 'no-referrer');
  try {
    const rawToken = req.query['token'];
    if (typeof rawToken !== 'string' || rawToken.length === 0) {
      return res.status(404).type('text/plain').send('Not Found');
    }
    // Token contract for this tree: one query by treeId + token; a correct token
    // that belongs to another tree still does not match here. Try the active token
    // first, then the prev token (v400) still within the 7 day grace.
    let tree = await prisma.familyTree.findFirst({
      where: { id: req.params.treeId, icsFeedToken: rawToken },
      select: { id: true, name: true },
    });
    if (!tree) {
      const prev = await prisma.familyTree.findFirst({
        where: { id: req.params.treeId, icsFeedTokenPrev: rawToken },
        select: { id: true, name: true, icsFeedRotatedAt: true },
      });
      if (prev && isPrevTokenWithinGrace(prev.icsFeedRotatedAt, new Date())) {
        tree = { id: prev.id, name: prev.name };
      }
    }
    if (!tree) {
      return res.status(404).type('text/plain').send('Not Found');
    }
    // birthDate is a non-nullable DateTime: the old string filter (`not: ''`)
    // made the ICS feed always fail, so it was removed.
    const members = await prisma.familyMember.findMany({
      where: { treeId: tree.id, isAlive: true },
      select: { id: true, name: true, birthDate: true },
    });
    const deceased = await prisma.familyMember.findMany({
      where: {
        treeId: tree.id,
        isAlive: false,
        OR: [{ haulOverrideDate: { not: null } }, { deathDate: { not: null } }],
      },
      select: { id: true, name: true, deathDate: true, haulOverrideDate: true },
    });
    const events = await prisma.lifeEvent.findMany({
      where: { treeId: tree.id, eventType: 'MARRIAGE', partnerMemberId: { not: null } },
      include: { date: true },
    });
    const pairIds = new Set<string>();
    for (const ev of events) {
      if (ev.memberId) pairIds.add(ev.memberId);
      if (ev.partnerMemberId) pairIds.add(ev.partnerMemberId);
    }
    const involved = pairIds.size === 0
      ? []
      : await prisma.familyMember.findMany({ where: { id: { in: Array.from(pairIds) } }, select: { id: true, name: true, isAlive: true } });
    const byId = new Map(involved.map((m) => [m.id, m]));
    const items: Parameters<typeof computeNextAnniversaries>[0] = [];
    for (const m of members) {
      items.push({ kind: 'birthday' as const, refId: m.id, displayName: m.name, date: isoDateOnly(m.birthDate) });
    }
    for (const m of deceased) {
      const haulDate = effectiveHaulDate(m.deathDate, m.haulOverrideDate);
      if (!haulDate) continue;
      items.push({ kind: 'haul' as const, refId: m.id, displayName: m.name, date: haulDate });
    }
    const seenPairs = new Set<string>();
    for (const ev of events) {
      if (!ev.partnerMemberId) continue;
      const date = ev.date;
      if (!date || date.dateKind !== 'EXACT') continue;
      if (date.yearStart === null || date.monthStart === null || date.dayStart === null) continue;
      const a = byId.get(ev.memberId);
      const b = byId.get(ev.partnerMemberId);
      if (!a || !a.isAlive || !b || !b.isAlive) continue;
      const marriageDate = `${String(date.yearStart).padStart(4, '0')}-${String(date.monthStart).padStart(2, '0')}-${String(date.dayStart).padStart(2, '0')}`;
      const pairId = [ev.memberId, ev.partnerMemberId].sort().join(':');
      if (seenPairs.has(pairId)) continue;
      seenPairs.add(pairId);
      const partnerNames: [string, string] = pairId.split(':')[0] === ev.memberId ? [a.name, b.name] : [b.name, a.name];
      items.push({ kind: 'wedding' as const, refId: pairId, displayName: partnerNames.join(' & '), date: marriageDate });
    }
    const entries = computeNextAnniversaries(items, new Date(), 730);
    const ics = buildIcsFeed(entries, { labels: ICS_LABELS, now: new Date(), name: tree.name });
    const etag = `W/"${createHash('sha256').update(ics).digest('hex')}"`;
    res.set('Cache-Control', 'private, no-cache');
    res.set('ETag', etag);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => {
      const candidate = t.trim();
      return candidate === etag || candidate === etag.slice(2);
    })) {
      return res.status(304).end();
    }
    res.set('Content-Type', 'text/calendar; charset=utf-8');
    return res.send(ics);
  } catch {
    res.status(500).type('text/plain').send('Internal Server Error');
  }
});

// ─── ICS feed token management (v394, phase 1) ────────────
//
// POST /api/v1/trees/:treeId/calendar-token/rotate: a new CSPRNG token
// (the generateInvitationToken pattern, ADR 0004). Since v400 the previous
// active token drops to icsFeedTokenPrev with icsFeedRotatedAt = now so the old
// feed URL stays alive during the 7 day grace (see the feed handler),
// then dies on its own without intervention. The 90 day automatic rotation
// scheduler uses exactly the same mechanism.
// DELETE /api/v1/trees/:treeId/calendar-token: revoke clears the active token
// AND the prev token at once so the feed dies completely. Both are
// owner/editor only per the GOAL v394 AC4 contract (stricter than the
// general matrix: a viewer is not a feed token manager). The full token is
// shown exactly once in the rotate response, the invitation precedent:
// "The full token is returned exactly once".

const isFeedTokenManager = (role: TreeRole): boolean => role === 'owner' || role === 'editor';

app.post('/api/v1/trees/:treeId/calendar-token/rotate', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  res.setHeader('Referrer-Policy', 'no-referrer');
  try {
    const tree = await prisma.familyTree.findUnique({ where: { id: req.params.treeId }, select: { id: true, icsFeedToken: true } });
    if (!tree) return res.status(404).json({ code: 'NOT_FOUND', message: 'Tree not found' });
    const role = await resolveTreeRole(req.userId!, req.params.treeId);
    if (role === null || !isFeedTokenManager(role)) {
      return res.status(403).json({ code: 'FORBIDDEN_TREE', message: 'Your role on this tree does not allow this action (manage_calendar_token)' });
    }
    const token = generateInvitationToken();
    await prisma.familyTree.update({
      where: { id: req.params.treeId },
      data: {
        icsFeedToken: token,
        // v400: the old token (if any) stays in prev until the grace expires.
        icsFeedTokenPrev: tree.icsFeedToken ?? null,
        icsFeedRotatedAt: new Date(),
      },
    });
    return res.status(200).json({ token });
  } catch {
    return res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Internal Server Error' });
  }
});

app.delete('/api/v1/trees/:treeId/calendar-token', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  res.setHeader('Referrer-Policy', 'no-referrer');
  try {
    const tree = await prisma.familyTree.findUnique({ where: { id: req.params.treeId }, select: { id: true } });
    if (!tree) return res.status(404).json({ code: 'NOT_FOUND', message: 'Tree not found' });
    const role = await resolveTreeRole(req.userId!, req.params.treeId);
    if (role === null || !isFeedTokenManager(role)) {
      return res.status(403).json({ code: 'FORBIDDEN_TREE', message: 'Your role on this tree does not allow this action (manage_calendar_token)' });
    }
    await prisma.familyTree.update({ where: { id: req.params.treeId }, data: { icsFeedToken: null, icsFeedTokenPrev: null, icsFeedRotatedAt: null } });
    return res.status(200).json({ revoked: true });
  } catch {
    return res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Internal Server Error' });
  }
});

// ─── Citation coverage (v281 phase ii, read-only aggregate) ───────────
//
// GET /api/v1/trees/:treeId/stats/citation-coverage returns the percentage
// of individuals covered by a citation, computed by the pure module
// src/lib/stats/citation-coverage.ts (v279). Exactly the anniversaries route pattern:
// guardTreeAction for 403 non-members (without WWW-Authenticate),
// requireAuthStatsLiving so the 401 on this path carries a Bearer challenge.
// Data source is two minimal-select queries: familyMember (id only) and lifeEvent
// (memberId, citationId only), no new prisma relation, no new column.
// Private cache with 304 revalidation, weak ETag from the payload hash.
// v281 addendum: a 304 response re-sends the ETag and Cache-Control headers
// (headers equivalent to 200 per RFC 9111); If-None-Match is matched on the hex
// value, and a client W/ prefix is ignored.
app.get('/api/v1/trees/:treeId/stats/citation-coverage', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const members = await prisma.familyMember.findMany({
      where: { treeId: req.params.treeId },
      select: { id: true },
    });
    const events = await prisma.lifeEvent.findMany({
      where: { treeId: req.params.treeId },
      select: { memberId: true, citationId: true },
    });
    const coverage = computeCitationCoverage(members, events);
    const body = JSON.stringify({ coverage });
    const etagHex = createHash('sha256').update(body).digest('hex');
    res.set('Cache-Control', 'private, no-cache');
    res.set('ETag', `W/"${etagHex}"`);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => {
      const candidate = t.trim();
      const candidateHex = (candidate.startsWith('W/') ? candidate.slice(2) : candidate).replaceAll('"', '');
      return candidateHex === etagHex;
    })) {
      // ETag and Cache-Control headers are set before this branch so the
      // 304 re-sends both, equivalent to 200 per RFC 9111.
      return res.status(304).end();
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  } catch (e) {
    res.status(500).json({ code: 'CITATION_COVERAGE_ERROR', message: (e as Error).message });
  }
});

// ─── Generations (v284 phase ii, read-only aggregate) ──────────────────────
//
// GET /api/v1/trees/:treeId/stats/generations returns the number of
// generations, computed by the pure module src/lib/stats/generations.ts
// (v282). Exactly the citation-coverage v281 route pattern: guardTreeAction
// for 403 non-members (without WWW-Authenticate), requireAuthStatsLiving
// so the 401 on this path carries a Bearer challenge. Data source is one minimal-
// select query: familyRelationship (memberId, relatedId, type only).
// Relation semantics (v284 contract): type 'parent' means memberId is the parent
// of relatedId (edge childId relatedId, parentId memberId), type 'child' is
// the reverse, and any other type is ignored. Non-PII aggregate response
// is only { generationCount }, no depthByMember or per-member field.
// Private cache with 304 revalidation, STRONG ETag from the body hash.
// RFC 9111 addendum: the 304 repeats the ETag and Cache-Control headers.
app.get('/api/v1/trees/:treeId/stats/generations', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const rels = await prisma.familyRelationship.findMany({
      where: { treeId: req.params.treeId },
      select: { memberId: true, relatedId: true, type: true },
    });
    const edges: { childId: string; parentId: string }[] = [];
    for (const r of rels) {
      if (r.type === 'parent') {
        edges.push({ childId: r.relatedId, parentId: r.memberId });
      } else if (r.type === 'child') {
        edges.push({ childId: r.memberId, parentId: r.relatedId });
      }
    }
    const { generationCount } = computeGenerations(edges);
    const body = JSON.stringify({ generationCount });
    const etagHex = createHash('sha256').update(body).digest('hex');
    res.set('Cache-Control', 'private, no-cache');
    res.set('ETag', `"${etagHex}"`);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => {
      const candidate = t.trim();
      const candidateHex = (candidate.startsWith('W/') ? candidate.slice(2) : candidate).replaceAll('"', '');
      return candidateHex === etagHex;
    })) {
      // ETag and Cache-Control headers are set before this branch so the
      // 304 re-sends both, equivalent to 200 per RFC 9111.
      return res.status(304).end();
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  } catch (e) {
    res.status(500).json({ code: 'GENERATIONS_ERROR', message: (e as Error).message });
  }
});

// ─── Family Size (v288 phase ii, read-only aggregate) ──────────────────────
//
// GET /api/v1/trees/:treeId/stats/family-size returns the family-sized
// aggregate from the pure module src/lib/stats/family-size-stats.ts
// (v287). Exactly the generations v284 route pattern: guardTreeAction for
// 403 non-members (without WWW-Authenticate), requireAuthStatsLiving
// so the 401 on this path carries a Bearer challenge. Data source is one
// minimal-select query: familyRelationship (memberId, relatedId, type only).
// Family formation semantics (firm v288 contract): type 'parent'
// means memberId is the parent of relatedId, type 'child' is the reverse,
// both fill childToParents (child to a normalized, sorted parent set),
// any other type is ignored. Family key A: each unique parent set is one
// family, childIds holds the children sharing that set. Family key B:
// each spouse sorted pair that does not appear as any key A
// becomes a childless family (empty childIds). The family units are
// passed to computeFamilySizeStats; a null module result (no families)
// is represented as familyCount 0, average and median null, max 0,
// an all-zero distribution (PM v288 decision). Non-PII aggregate response
// with no individual fields. Private cache with 304 revalidation, STRONG
// ETag from the body hash, and the 304 repeats ETag and Cache-Control per the
// RFC 9111 addendum (v281 v284 pattern).
function buildFamilyUnits(
  rels: { memberId: string; relatedId: string; type: string }[],
): { familyId: string; childIds: string[] }[] {
  // childToParents: child to a normalized parent set (dedupe, then sorted
  // when the key is formed).
  const childToParents = new Map<string, Set<string>>();
  for (const r of rels) {
    if (r.type === 'parent') {
      const set = childToParents.get(r.relatedId) ?? new Set<string>();
      set.add(r.memberId);
      childToParents.set(r.relatedId, set);
    } else if (r.type === 'child') {
      const set = childToParents.get(r.memberId) ?? new Set<string>();
      set.add(r.relatedId);
      childToParents.set(r.memberId, set);
    }
  }
  // Family key A: each unique parent set is one family, childIds = the children
  // sharing that parent set.
  const familyA = new Map<string, string[]>();
  for (const [childId, parents] of childToParents) {
    const key = [...parents].sort().join('|');
    const bucket = familyA.get(key);
    if (bucket) bucket.push(childId);
    else familyA.set(key, [childId]);
  }
  // familyId = the family key already used for grouping, so each unit has a
  // stable identity without inventing an index order. This field is not read
  // by computeFamilySizeStats; computeChildrenPerFamily*Distribution requires
  // it in the input type.
  const units: { familyId: string; childIds: string[] }[] = [...familyA.entries()].map(([familyId, childIds]) => ({ familyId, childIds }));
  // Family key B: a spouse sorted pair that differs from every key A,
  // with empty childIds. Keys already used (A or B) are recorded so duplicate
  // spouse rows do not create twin units.
  const seenKeys = new Set(familyA.keys());
  for (const r of rels) {
    if (r.type !== 'spouse') continue;
    const pair = [r.memberId, r.relatedId].sort().join('|');
    if (!seenKeys.has(pair)) {
      seenKeys.add(pair);
      units.push({ familyId: pair, childIds: [] });
    }
  }
  return units;
}

app.get('/api/v1/trees/:treeId/stats/family-size', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const rels = await prisma.familyRelationship.findMany({
      where: { treeId: req.params.treeId },
      select: { memberId: true, relatedId: true, type: true },
    });
    const stats = computeFamilySizeStats(buildFamilyUnits(rels));
    const payload = stats ?? {
      average: null,
      median: null,
      max: 0,
      distribution: { zero: 0, oneToTwo: 0, threeToFour: 0, fivePlus: 0 },
      familyCount: 0,
      excludedCount: 0,
    };
    const body = JSON.stringify(payload);
    const etagHex = createHash('sha256').update(body).digest('hex');
    res.set('Cache-Control', 'private, no-cache');
    res.set('ETag', `"${etagHex}"`);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => {
      const candidate = t.trim();
      const candidateHex = (candidate.startsWith('W/') ? candidate.slice(2) : candidate).replaceAll('"', '');
      return candidateHex === etagHex;
    })) {
      // ETag and Cache-Control headers are set before this branch so the
      // 304 re-sends both, equivalent to 200 per RFC 9111.
      return res.status(304).end();
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  } catch (e) {
    res.status(500).json({ code: 'FAMILY_SIZE_ERROR', message: (e as Error).message });
  }
});

// ─── Oldest living (v302 phase ii, read-only ranked list) ─────────────
//
// GET /api/v1/trees/:treeId/stats/oldest-living returns the ranking of
// the oldest living members from the pure module src/lib/stats/oldest-living.ts
// (v301 phase i, UNCHANGED). Exactly the stats/living and
// family-size route pattern: guardTreeAction 'view_tree' for 403 non-members (without
// WWW-Authenticate), requireAuthStatsLiving so the 401 on this path
// carries a Bearer challenge. Minimal select: id, birthDate, isAlive,
// privacyStatus, no relations. Server filter before the module: isAlive
// true AND privacyStatus not equal to 'private' (gap 3, consistent with
// src/lib/privacy/exportPrivacyGate.ts: private = redact), so a private
// member never leaks even when the oldest. topN query is an integer 1
// to 50, default 10; non-integer or out of range is answered 400
// { code: 'INVALID_TOP_N' }. Output { results: [{ id, ageYears }] }
// with no name, birthDate, or other PII field; an explicit id is allowed
// for authorized client-side joins (v302 contract decision).
// Private no-cache, strong sha256 body ETag, a matching If-None-Match is
// answered 304 explicitly (v288 pattern).
app.get('/api/v1/trees/:treeId/stats/oldest-living', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const rawTopN = req.query['topN'];
    const topN = rawTopN === undefined ? 10 : Number(rawTopN);
    if (!Number.isInteger(topN) || topN < 1 || topN > 50) {
      return res.status(400).json({ code: 'INVALID_TOP_N', message: 'topN must be an integer between 1 and 50' });
    }
    const members = await prisma.familyMember.findMany({
      where: { treeId: req.params.treeId },
      select: { id: true, birthDate: true, isAlive: true, privacyStatus: true },
    });
    const kandidat = members
      .filter((m) => m.isAlive && m.privacyStatus !== 'private')
      .map((m) => ({ id: m.id, birthDate: isoDateOnly(m.birthDate), isAlive: m.isAlive }));
    const results = computeOldestLiving(kandidat, topN);
    const body = JSON.stringify({ results });
    const etagHex = createHash('sha256').update(body).digest('hex');
    res.set('Cache-Control', 'private, no-cache');
    res.set('ETag', `"${etagHex}"`);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => {
      const candidate = t.trim();
      const candidateHex = (candidate.startsWith('W/') ? candidate.slice(2) : candidate).replaceAll('"', '');
      return candidateHex === etagHex;
    })) {
      // ETag and Cache-Control headers are set before this branch so the
      // 304 re-sends both, equivalent to 200 per RFC 9111.
      return res.status(304).end();
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  } catch (e) {
    res.status(500).json({ code: 'OLDEST_LIVING_API_ERROR', message: (e as Error).message });
  }
});

// ─── Place distribution map (v399, read-only aggregate) ──────────
//
// GET /api/v1/trees/:treeId/places/distribution returns the aggregate
// points {lat,lng,count} from the pure module
// src/lib/places/distribution/placeDistribution.ts (v399). A payload of
// pure numbers: no place name, no member identity. Rounding to
// 2 decimals merges coordinates that fall in the same cell. Exactly the
// stats route pattern: requireAuthStatsLiving so a 401 carries a
// Bearer challenge, guardTreeAction 'view_tree' so every member role of the
// tree (owner, editor, viewer) may view, 404 for a missing tree,
// 403 for a non-member. Cache-Control private without a positive max-age.
app.get('/api/v1/trees/:treeId/places/distribution', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const places = await prisma.place.findMany({
      where: { treeId: req.params.treeId },
      select: { latitude: true, longitude: true },
    });
    const result = computePlaceCoordDistribution(
      places.map((p) => ({ latitude: p.latitude, longitude: p.longitude })),
    );
    const body = JSON.stringify(result);
    const etag = `"${createHash('sha256').update(body).digest('hex')}"`;
    res.set('Cache-Control', 'private, no-cache');
    res.set('ETag', etag);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => t.trim() === etag)) {
      return res.status(304).end();
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  } catch (e) {
    res.status(500).json({ code: 'PLACES_DISTRIBUTION_ERROR', message: (e as Error).message });
  }
});

// ─── Stats By-Century from LifeEvent (v383, read-only aggregate) ──────────
//
// GET /api/v1/trees/:treeId/stats/births-by-century, deaths-by-century,
// weddings-by-century, divorces-by-century: the four century aggregations are
// now served from LifeEvent rows via the pure event-entity-reads module
// (v381 v382, UNCHANGED), cutting the API source of truth over to the entity
// per the GAP 0.6 ADR 0011 wiring phase. Exactly the marriage-months route
// pattern (v291): requireAuthStatsLiving so a 401 carries a Bearer challenge,
// guardTreeAction view_tree for 403 non-members (without
// WWW-Authenticate). Data source is one lifeEvent query per eventType
// (BIRTH DEATH MARRIAGE DIVORCE) with include date, EntityEventInput mapping
// with no N+1 and no new prisma relation. Non-PII aggregate response from
// compute*ByCenturyFromEvents. Private cache with 304 revalidation, STRONG
// ETag from the body hash, and the 304 repeats ETag and Cache-Control per RFC 9111.
//
// v384 cutover: the STATS_READ_SOURCE env var (entity | legacy, default entity)
// selects the aggregation path. legacy runs the existing legacy compute
// over records mapped from the same LifeEvent rows
// (isoDateFromPartial only for a complete EXACT, familyId parity pattern),
// giving an instant rollback path without a redeploy (a restart suffices).
// Paths and response contracts do not change on either path.

// GET /api/v1/trees/:treeId/stats/births-by-century from LifeEvent BIRTH.
app.get('/api/v1/trees/:treeId/stats/births-by-century', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const events = await prisma.lifeEvent.findMany({
      where: { treeId: req.params.treeId, eventType: 'BIRTH' },
      include: { date: true },
    });
    const rows: EntityEventInput[] = events.map((ev) => ({
      subjectId: ev.memberId,
      partnerSubjectId: ev.partnerMemberId,
      dateKind: ev.date?.dateKind ?? null,
      yearStart: ev.date?.yearStart ?? null,
      monthStart: ev.date?.monthStart ?? null,
      dayStart: ev.date?.dayStart ?? null,
    }));
    const payload = resolveReadSource(process.env['STATS_READ_SOURCE']) === 'legacy'
      ? computeBirthsByCentury(events.map((ev) => ({
          personId: ev.memberId,
          birthDate: isoDateFromPartial(ev.date?.dateKind ?? null, ev.date?.yearStart ?? null, ev.date?.monthStart ?? null, ev.date?.dayStart ?? null),
        })))
      : computeBirthsByCenturyFromEvents(rows);
    const body = JSON.stringify(payload);
    const etagHex = createHash('sha256').update(body).digest('hex');
    res.set('Cache-Control', 'private, no-cache');
    res.set('ETag', `"${etagHex}"`);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => {
      const candidate = t.trim();
      const candidateHex = (candidate.startsWith('W/') ? candidate.slice(2) : candidate).replaceAll('"', '');
      return candidateHex === etagHex;
    })) {
      return res.status(304).end();
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  } catch (e) {
    res.status(500).json({ code: 'BIRTHS_BY_CENTURY_ERROR', message: (e as Error).message });
  }
});

// GET /api/v1/trees/:treeId/stats/deaths-by-century from LifeEvent DEATH.
app.get('/api/v1/trees/:treeId/stats/deaths-by-century', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const events = await prisma.lifeEvent.findMany({
      where: { treeId: req.params.treeId, eventType: 'DEATH' },
      include: { date: true },
    });
    const rows: EntityEventInput[] = events.map((ev) => ({
      subjectId: ev.memberId,
      partnerSubjectId: ev.partnerMemberId,
      dateKind: ev.date?.dateKind ?? null,
      yearStart: ev.date?.yearStart ?? null,
      monthStart: ev.date?.monthStart ?? null,
      dayStart: ev.date?.dayStart ?? null,
    }));
    const payload = resolveReadSource(process.env['STATS_READ_SOURCE']) === 'legacy'
      ? computeDeathsByCentury(events.map((ev) => ({
          personId: ev.memberId,
          deathDate: isoDateFromPartial(ev.date?.dateKind ?? null, ev.date?.yearStart ?? null, ev.date?.monthStart ?? null, ev.date?.dayStart ?? null),
        })))
      : computeDeathsByCenturyFromEvents(rows);
    const body = JSON.stringify(payload);
    const etagHex = createHash('sha256').update(body).digest('hex');
    res.set('Cache-Control', 'private, no-cache');
    res.set('ETag', `"${etagHex}"`);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => {
      const candidate = t.trim();
      const candidateHex = (candidate.startsWith('W/') ? candidate.slice(2) : candidate).replaceAll('"', '');
      return candidateHex === etagHex;
    })) {
      return res.status(304).end();
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  } catch (e) {
    res.status(500).json({ code: 'DEATHS_BY_CENTURY_ERROR', message: (e as Error).message });
  }
});

// GET /api/v1/trees/:treeId/stats/weddings-by-century from LifeEvent MARRIAGE
// pairs (partnerMemberId not null, the v275 anniversaries pattern).
app.get('/api/v1/trees/:treeId/stats/weddings-by-century', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const events = await prisma.lifeEvent.findMany({
      where: { treeId: req.params.treeId, eventType: 'MARRIAGE', partnerMemberId: { not: null } },
      include: { date: true },
    });
    const rows: EntityEventInput[] = events.map((ev) => ({
      subjectId: ev.memberId,
      partnerSubjectId: ev.partnerMemberId,
      dateKind: ev.date?.dateKind ?? null,
      yearStart: ev.date?.yearStart ?? null,
      monthStart: ev.date?.monthStart ?? null,
      dayStart: ev.date?.dayStart ?? null,
    }));
    const payload = resolveReadSource(process.env['STATS_READ_SOURCE']) === 'legacy'
      ? computeWeddingsByCentury(events.map((ev) => ({
          familyId: ev.partnerMemberId ? `${ev.memberId}<${ev.partnerMemberId}>` : ev.memberId,
          marriageDate: isoDateFromPartial(ev.date?.dateKind ?? null, ev.date?.yearStart ?? null, ev.date?.monthStart ?? null, ev.date?.dayStart ?? null),
        })))
      : computeWeddingsByCenturyFromEvents(rows);
    const body = JSON.stringify(payload);
    const etagHex = createHash('sha256').update(body).digest('hex');
    res.set('Cache-Control', 'private, no-cache');
    res.set('ETag', `"${etagHex}"`);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => {
      const candidate = t.trim();
      const candidateHex = (candidate.startsWith('W/') ? candidate.slice(2) : candidate).replaceAll('"', '');
      return candidateHex === etagHex;
    })) {
      return res.status(304).end();
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  } catch (e) {
    res.status(500).json({ code: 'WEDDINGS_BY_CENTURY_ERROR', message: (e as Error).message });
  }
});

// GET /api/v1/trees/:treeId/stats/divorces-by-century from LifeEvent DIVORCE
// pairs (partnerMemberId not null).
app.get('/api/v1/trees/:treeId/stats/divorces-by-century', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const events = await prisma.lifeEvent.findMany({
      where: { treeId: req.params.treeId, eventType: 'DIVORCE', partnerMemberId: { not: null } },
      include: { date: true },
    });
    const rows: EntityEventInput[] = events.map((ev) => ({
      subjectId: ev.memberId,
      partnerSubjectId: ev.partnerMemberId,
      dateKind: ev.date?.dateKind ?? null,
      yearStart: ev.date?.yearStart ?? null,
      monthStart: ev.date?.monthStart ?? null,
      dayStart: ev.date?.dayStart ?? null,
    }));
    const payload = resolveReadSource(process.env['STATS_READ_SOURCE']) === 'legacy'
      ? computeDivorcesByCentury(events.map((ev) => ({
          familyId: ev.partnerMemberId ? `${ev.memberId}<${ev.partnerMemberId}>` : ev.memberId,
          divorceDate: isoDateFromPartial(ev.date?.dateKind ?? null, ev.date?.yearStart ?? null, ev.date?.monthStart ?? null, ev.date?.dayStart ?? null),
        })))
      : computeDivorcesByCenturyFromEvents(rows);
    const body = JSON.stringify(payload);
    const etagHex = createHash('sha256').update(body).digest('hex');
    res.set('Cache-Control', 'private, no-cache');
    res.set('ETag', `"${etagHex}"`);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => {
      const candidate = t.trim();
      const candidateHex = (candidate.startsWith('W/') ? candidate.slice(2) : candidate).replaceAll('"', '');
      return candidateHex === etagHex;
    })) {
      return res.status(304).end();
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  } catch (e) {
    res.status(500).json({ code: 'DIVORCES_BY_CENTURY_ERROR', message: (e as Error).message });
  }
});

// ─── Marriage Months (v291 phase ii, read-only aggregate) ───────────────────
//
// GET /api/v1/trees/:treeId/stats/marriage-months returns the first-marriage
// month distribution per person from the pure module
// src/lib/stats/marriage-months.ts (v283, UNCHANGED). Exactly the family-size
// route pattern (v288): guardTreeAction for 403 non-members (without
// WWW-Authenticate), requireAuthStatsLiving so the 401 on this path carries a
// Bearer challenge. Data source is one paired MARRIAGE lifeEvent query
// (the v275 anniversaries route pattern): partnerMemberId not null, include date.
// Per-event mapping to MarriagePairInput WITHOUT a dateKind filter on the server
// (the module filters monthStart): pairId is the sorted spouse pair, dateKind and
// yearStart monthStart dayStart from PartialDate, may be null. JSON response:
// countsByMonth (12 GEDCOM keys JAN..DEC), marriageCount, excludedCount.
// Non-PII aggregate with no individual fields. Private cache with 304
// revalidation, STRONG ETag from the body hash, and the 304 repeats ETag and
// Cache-Control per the RFC 9111 addendum (v288 v281 v284 pattern).
app.get('/api/v1/trees/:treeId/stats/marriage-months', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const events = await prisma.lifeEvent.findMany({
      where: { treeId: req.params.treeId, eventType: 'MARRIAGE', partnerMemberId: { not: null } },
      include: { date: true },
    });
    const pairs: MarriagePairInput[] = events.map((ev) => {
      const sortedPair = [ev.memberId, ev.partnerMemberId as string].sort();
      return {
        pairId: sortedPair.join(':'),
        spouseAId: sortedPair[0],
        spouseBId: sortedPair[1],
        dateKind: ev.date?.dateKind ?? '',
        yearStart: ev.date?.yearStart ?? null,
        monthStart: ev.date?.monthStart ?? null,
        dayStart: ev.date?.dayStart ?? null,
      };
    });
    const payload = computeMarriageMonths(pairs);
    const body = JSON.stringify(payload);
    const etagHex = createHash('sha256').update(body).digest('hex');
    res.set('Cache-Control', 'private, no-cache');
    res.set('ETag', `"${etagHex}"`);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => {
      const candidate = t.trim();
      const candidateHex = (candidate.startsWith('W/') ? candidate.slice(2) : candidate).replaceAll('"', '');
      return candidateHex === etagHex;
    })) {
      // ETag and Cache-Control headers are set before this branch so the
      // 304 re-sends both, equivalent to 200 per RFC 9111.
      return res.status(304).end();
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  } catch (e) {
    res.status(500).json({ code: 'MARRIAGE_MONTHS_ERROR', message: (e as Error).message });
  }
});

// ─── Tree Health (v293 phase ii, read-only aggregate) ───────────────────────
//
// GET /api/v1/trees/:treeId/stats/tree-health returns the generation depth
// and pedigree completeness from the pure module
// src/lib/genealogy/tree-health.ts (v292, UNCHANGED). Exactly the
// marriage-months route pattern (v291): requireAuthStatsLiving so the 401 on
// this path carries a Bearer challenge, guardTreeAction view_tree for
// 403 non-members (without WWW-Authenticate). Two data queries: familyMember
// select id and familyRelationship select memberId relatedId type, both
// filtered by treeId. Inline server-side graph mapping: type 'parent' rows
// are grouped per child (relatedId = child, memberId is the parents list),
// spouse rows are ignored because both health functions only read
// parentEdges; unions empty and personIds from the member id list.
// Aggregate response { rootId, maxGenerations, generationDepth,
// pedigreeCompleteness } with no individual fields. Private cache with
// 304 revalidation, STRONG ETag from the body hash, and the 304 repeats ETag
// and Cache-Control per RFC 9111 (v288 v291 pattern).
app.get('/api/v1/trees/:treeId/stats/tree-health', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const rootId = req.query['rootId'];
    if (typeof rootId !== 'string' || rootId.length === 0) {
      return res.status(400).json({ code: 'TREE_HEALTH_ROOT_REQUIRED', message: 'Query param rootId is required' });
    }
    let maxGenerations = 8;
    const rawMaxGen = req.query['maxGenerations'];
    if (rawMaxGen !== undefined) {
      const parsed = Number(rawMaxGen);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 20) {
        return res.status(400).json({ code: 'TREE_HEALTH_MAXGEN_INVALID', message: 'maxGenerations must be an integer between 1 and 20' });
      }
      maxGenerations = parsed;
    }
    const [members, relationships] = await Promise.all([
      prisma.familyMember.findMany({ where: { treeId: req.params.treeId }, select: { id: true } }),
      prisma.familyRelationship.findMany({
        where: { treeId: req.params.treeId },
        select: { memberId: true, relatedId: true, type: true },
      }),
    ]);
    const personIds = members.map((m) => m.id);
    if (!personIds.includes(rootId)) {
      return res.status(404).json({ code: 'ROOT_NOT_FOUND', message: 'Root not found in this tree' });
    }
    const parentEdges: ParentEdge[] = [];
    const parentsByChild = new Map<string, string[]>();
    for (const rel of relationships) {
      if (rel.type !== 'parent') continue;
      const list = parentsByChild.get(rel.relatedId) ?? [];
      list.push(rel.memberId);
      parentsByChild.set(rel.relatedId, list);
    }
    for (const [child, parents] of parentsByChild) {
      parentEdges.push({ child, fam: child, parents, pedi: 'birth' });
    }
    const graph: FamilyGraph = { personIds, unions: [], parentEdges };
    const payload = {
      rootId,
      maxGenerations,
      generationDepth: computeGenerationDepth(graph, rootId),
      pedigreeCompleteness: computePedigreeCompleteness(graph, rootId, maxGenerations),
    };
    const body = JSON.stringify(payload);
    const etagHex = createHash('sha256').update(body).digest('hex');
    res.set('Cache-Control', 'private, no-cache');
    res.set('ETag', `"${etagHex}"`);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => {
      const candidate = t.trim();
      const candidateHex = (candidate.startsWith('W/') ? candidate.slice(2) : candidate).replaceAll('"', '');
      return candidateHex === etagHex;
    })) {
      // ETag and Cache-Control headers are set before this branch so the
      // 304 re-sends both, equivalent to 200 per RFC 9111.
      return res.status(304).end();
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  } catch (e) {
    res.status(500).json({ code: 'TREE_HEALTH_ERROR', message: (e as Error).message });
  }
});

// Children per family (v306 phase ii, aggregate distribution).
//
// GET /api/v1/trees/:treeId/stats/children-per-family returns the
// number-of-children-per-family distribution from the pure module
// src/lib/stats/children-per-family.ts (v297 phase i, UNCHANGED).
// Families are formed via the existing buildFamilyUnits helper (UNCHANGED),
// minimal select per the family-size pattern. Output
// { distribution: [{ children, familyCount }], familyCount, average }
// with no PII field at all (no member id, name, or date).
// An empty tree yields a zero payload straight from the module. The endpoint
// is tree-wide with no query param so there is no 400 case.
// Private no-cache, strong sha256 body ETag, a matching If-None-Match is
// answered 304 explicitly (the family-size and v288 pattern).
app.get('/api/v1/trees/:treeId/stats/children-per-family', requireAuthStatsLiving, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const rels = await prisma.familyRelationship.findMany({
      where: { treeId: req.params.treeId },
      select: { memberId: true, relatedId: true, type: true },
    });
    const payload = computeChildrenPerFamilyDistribution(buildFamilyUnits(rels));
    const body = JSON.stringify(payload);
    const etagHex = createHash('sha256').update(body).digest('hex');
    res.set('Cache-Control', 'private, no-cache');
    res.set('ETag', `"${etagHex}"`);
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some((t) => {
      const candidate = t.trim();
      const candidateHex = (candidate.startsWith('W/') ? candidate.slice(2) : candidate).replaceAll('"', '');
      return candidateHex === etagHex;
    })) {
      // ETag and Cache-Control headers are set before this branch so the
      // 304 re-sends both, equivalent to 200 per RFC 9111.
      return res.status(304).end();
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  } catch (e) {
    res.status(500).json({ code: 'CHILDREN_PER_FAMILY_ERROR', message: (e as Error).message });
  }
});

app.get('/api/v1/members/:id', requireAuth, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const m = await prisma.familyMember.findUnique({ where: { id: req.params.id } });
    if (!m) return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found' });
    // v423-ac2a: RESN read enforcement fail-closed. CONFIDENTIAL (and
    // LOCKED, which covers the hidden axis) plus unknown verbatim tokens
    // are hidden with a 404 identical to a missing member (anti-enumeration),
    // consistent with the v261-i privacy read wiring pattern below.
    if (isResnHidden({ resnVerbatim: m.resnVerbatim })) {
      return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found' });
    }
    const guard = await guardTreeAction(req.userId!, m.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    // Owner/editor manage the tree: full detail with no relationship redaction
    // (ADR 0002). RESN LOCKED/CONFIDENTIAL still 404 above for every role.
    if (guard.role === 'owner' || guard.role === 'editor') {
      return res.json(formatMember(m));
    }
    // Privacy read wiring v261-i: hidden is answered with a 404 identical
    // to a missing member (anti-enumeration); self and deceased pass fully
    // through the v260-i rule order.
    const [viewer, relationships, settings] = await Promise.all([
      prisma.user.findUnique({ where: { id: req.userId! }, select: { email: true } }),
      prisma.familyRelationship.findMany({ where: { treeId: m.treeId } }),
      getActiveFamilyPrivacySettings(m.treeId),
    ]);
    const treeMembers = await prisma.familyMember.findMany({
      where: { treeId: m.treeId },
      select: { id: true, email: true },
    });
    const relation = resolveViewerRelation({
      viewerEmail: viewer?.email ?? null,
      members: treeMembers.map((tm) => ({ id: tm.id, email: tm.email })),
      relationships: relationships.map((r) => ({ memberId: r.memberId, relatedId: r.relatedId, type: r.type })),
      targetMemberId: m.id,
    });
    // v441 phase 1: kinship distance from the viewer to the target member.
    // The viewer is matched by email (viewer-relation pattern): exactly one
    // member with the same email = viewerId; otherwise the viewer is treated
    // as unconnected. Outside N (including non-connected) the 200 response has a
    // name-only minimal body, structurally identical for every case outside the
    // bound (anti-enumeration, no OWASP discrimination factor).
    const viewerEmailNorm = (viewer?.email ?? '').trim().toLowerCase();
    let viewerMemberId: string | null = null;
    if (viewerEmailNorm) {
      const matches = treeMembers.filter(
        (tm) => (tm.email ?? '').trim().toLowerCase() === viewerEmailNorm,
      );
      if (matches.length === 1) viewerMemberId = matches[0].id;
    }
    const kinshipDistance = calculateRelationshipDistance(
      relationships.map((r) => ({ memberId: r.memberId, relatedId: r.relatedId, type: r.type })),
      viewerMemberId,
      m.id,
      settings.relationshipSteps,
    );
    // v445 phase 2: post-death. Deceased for N years or more since deathDate
    // is read in full regardless of kinship distance (privacyStatus does not hold).
    if (isPosthumouslyPublic(m.deathDate, settings.posthumousYears, new Date())) {
      return res.json(formatMember(m));
    }
    if (kinshipDistance === null || kinshipDistance > settings.relationshipSteps) {
      // The family mode determines the out-of-range payload: name-only
      // drops details, redact-full drops everything except the phase 1
      // minimal shape (the name stays visible there).
      if (settings.relationshipMode === 'name-only') {
        return res.json({
          id: m.id,
          treeId: m.treeId,
          name: m.name,
          isAlive: m.isAlive,
          generation: m.generation ?? null,
          gender: m.gender ?? null,
        });
      }
      return res.json({
        id: m.id,
        treeId: m.treeId,
        name: '',
        isAlive: m.isAlive,
        generation: m.generation ?? null,
        gender: m.gender ?? null,
      });
    }
    const minimal = {
      id: m.id,
      treeId: m.treeId,
      name: m.name,
      isAlive: m.isAlive,
      privacyStatus: m.privacyStatus,
      generation: m.generation,
      gender: m.gender,
    };
    // v445 phase 2: the visibility decision reads the family settings
    // (post-death; the N steps and mode are handled above).
    const visibilityDecision = resolveVisibilityWithSettings(
      {
        viewerRelation: relation,
        privacyStatus: (m.privacyStatus as 'shared' | 'private' | null | undefined) ?? null,
        isAlive: m.isAlive,
        deathDate: m.deathDate,
      },
      settings,
      new Date(),
    );
    const decision = redactMember(minimal, visibilityDecision);
    if (decision === null) return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found' });
    // 'full' returns the input object as is (same reference): the full
    // response uses the complete formatMember per the contract.
    res.json(decision === minimal ? formatMember(m) : decision);
  } catch (e) {
    res.status(500).json({ code: 'MEMBER_ERROR', message: (e as Error).message });
  }
});

// ─── v445 phase 2: per-family relationship-privacy settings (API) ───

// GET: every family member may read the effective settings
// (transparent; the same values applied to their own responses).
app.get('/api/v1/trees/:treeId/privacy-settings', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const settings = await getActiveFamilyPrivacySettings(req.params.treeId);
    res.json(settings);
  } catch (e) {
    res.status(500).json({ code: 'PRIVACY_SETTINGS_ERROR', message: (e as Error).message });
  }
});

// PUT: family owner/admin only (owner/editor, the relationships v412 role
// check pattern). Validation is in the pure module; a value out of range is
// rejected with 422 and an error code mapped to i18n in the UI. 1:1 upsert.
// No cache: the next PUT is immediately visible to GET and enforcement.
app.put('/api/v1/trees/:treeId/privacy-settings', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'edit_member');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const normalized = normalizeFamilyPrivacySettings(req.body);
    const { errors } = normalized;
    // `value` is optional in the pure module result type; the implementation
    // always returns an object, so an empty fallback does not change behavior.
    const value = normalized.value ?? {};
    if (errors.length > 0) {
      return res.status(422).json({ code: 'INVALID_PRIVACY_SETTINGS', errors });
    }
    if (Object.keys(value).length === 0) {
      return res.status(422).json({ code: 'INVALID_PRIVACY_SETTINGS', errors: ['relationshipPrivacy.error.emptyBody'] });
    }
    const existing = await prisma.familyPrivacySettings.findUnique({ where: { treeId: req.params.treeId } });
    const data = {
      relationshipSteps: value.relationshipSteps,
      relationshipMode: value.relationshipMode,
      posthumousYears: value.posthumousYears,
    };
    const row = existing
      ? await prisma.familyPrivacySettings.update({ where: { treeId: req.params.treeId }, data })
      : await prisma.familyPrivacySettings.create({ data: { treeId: req.params.treeId, ...data } });
    res.json({
      relationshipSteps: row.relationshipSteps,
      relationshipMode: row.relationshipMode,
      posthumousYears: row.posthumousYears,
    });
  } catch (e) {
    res.status(500).json({ code: 'PRIVACY_SETTINGS_ERROR', message: (e as Error).message });
  }
});

// ─── Mass-assignment guard (P2) ─────────────────────────
// The member request body is NO longer spread raw into Prisma. Without an
// allowlist, a client could smuggle protected columns (another treeId,
// privacyStatus without a consent record, mergedIntoId, resnVerbatim,
// photoUrl). The list below is the only legitimate write surface; other
// keys are ignored silently, not passed through.
const MEMBER_WRITABLE_FIELDS = [
  'name',
  'nickname',
  'marga',
  'gender',
  'sexGed',
  'birthDate',
  'birthDateGed',
  'deathDate',
  'deathDateGed',
  'birthPlace',
  'currentLocation',
  'profession',
  'education',
  'isAlive',
  'generation',
  'maritalStatus',
  'notes',
  'email',
  'phone',
  'associations',
  'haulOverrideDate',
] as const;

const RELATIONSHIP_WRITABLE_FIELDS = ['memberId', 'relatedId', 'type'] as const;
const RELATIONSHIP_TYPES = ['spouse', 'parent', 'child', 'sibling'] as const;

/** Take only allowed keys whose value is not undefined. */
function pickWritable<T extends string>(body: unknown, allowed: readonly T[]): Partial<Record<T, unknown>> {
  const source = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const out: Partial<Record<T, unknown>> = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) {
      out[key] = source[key];
    }
  }
  return out;
}

/**
 * birthDate is a required DateTime (default now()). Old clients/seed may
 * send an empty string or a date only ("1940-01-01"); Prisma rejects
 * both ("premature end of input. Expected ISO-8601 DateTime") so the
 * route responds 500. An empty key is dropped (create uses the default, update
 * leaves the column untouched), and a date only is normalized to an ISO datetime in UTC.
 */
function normalizeBirthDateField(fields: Partial<Record<string, unknown>>): void {
  const value = fields['birthDate'];
  if (value === '' || value === null) {
    delete fields['birthDate'];
    return;
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    if (!Number.isNaN(parsed.getTime())) fields['birthDate'] = parsed.toISOString();
  }
}

app.post('/api/v1/trees/:treeId/members', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'create_member');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (name.length === 0) {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'name is required' });
    }
    const writable = pickWritable(req.body, MEMBER_WRITABLE_FIELDS);
    normalizeBirthDateField(writable);
    const data = {
      ...(writable as Record<string, unknown>),
      name,
      treeId: req.params.treeId,
      sexGed: typeof req.body?.sexGed === 'string' ? req.body.sexGed : null,
    } as unknown as Prisma.FamilyMemberUncheckedCreateInput;
    const m = await prisma.familyMember.create({ data });
    res.status(201).json(formatMember(m));
  } catch (e) {
    res.status(500).json({ code: 'MEMBER_ERROR', message: (e as Error).message });
  }
});

// POST /api/v1/members/:id/photo (v398): upload a member photo. Accepts
// multipart/form-data (file field `photo`) or JSON { photoBase64 }.
// v275 guard pattern: 401 via requireAuth, 403 FORBIDDEN_TREE for the
// owner/editor role (edit_member) via guardTreeAction, 404 member/tree.
// Size validation 10 MB + magic bytes allowlist JPEG/PNG/WebP at a single
// gate validatePhotoUpload; the UUID filename is generated by the server and
// stored in an uploads directory outside the webroot; no file execution.
// Honest 422 per code: EMPTY_FILE, TOO_LARGE, NOT_AN_IMAGE, NO_PAYLOAD.
app.post('/api/v1/members/:id/photo', requireAuth, express.raw({ type: () => true, limit: '12mb' }), async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const existing = await prisma.familyMember.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found' });
    const guard = await guardTreeAction(req.userId!, existing.treeId, 'edit_member');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });

    // express.raw is only active for multipart; JSON has already been parsed
    // by the global express.json(). Take the raw multipart body from req.body.
    const contentType = req.headers['content-type'];
    const isMultipart = typeof contentType === 'string' && contentType.toLowerCase().includes('multipart/form-data');
    const rawBody = isMultipart && Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : null;
    const payload = extractPhotoPayload(req.body, rawBody, contentType);
    if (payload === null) {
      return res.status(422).json({ code: 'NO_PAYLOAD', message: 'No photo payload found (expected file field photo or photoBase64)' });
    }
    const verdict = validatePhotoUpload(payload.bytes);
    if (!verdict.ok) {
      return res.status(422).json({ code: verdict.reason, message: `Photo rejected: ${verdict.reason}` });
    }

    const fileName = `${randomUUID()}.${PHOTO_EXT[verdict.mime]}`;
    const dir = photoUploadsDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, fileName), payload.bytes);

    const photoUrl = photoEndpointUrl(existing.id, fileName);
    const m = await prisma.familyMember.update({ where: { id: existing.id }, data: { photoUrl } });

    // Clean up the old file so it does not become orphaned when replacing the photo.
    const oldPath = photoFilePath(existing);
    if (oldPath !== null && fs.existsSync(oldPath)) {
      try {
        fs.unlinkSync(oldPath);
      } catch {
        // Failing to delete the old file does not fail the new upload.
      }
    }
    res.json({ ok: true, photoUrl, member: formatMember(m) });
  } catch (e) {
    res.status(500).json({ code: 'PHOTO_UPLOAD_ERROR', message: (e as Error).message });
  }
});

// GET /api/v1/members/:id/photo (v398): serve an authorized photo file.
// Every tree member (view_tree) may view; a guest outside the tree gets 403,
// a missing member/tree gets 404. Cache-Control private, no public cache.
app.get('/api/v1/members/:id/photo', requireAuth, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const existing = await prisma.familyMember.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found' });
    const guard = await guardTreeAction(req.userId!, existing.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const filePath = photoFilePath(existing);
    if (filePath === null || !fs.existsSync(filePath)) {
      return res.status(404).json({ code: 'NOT_FOUND', message: 'Photo not found' });
    }
    const bytes = fs.readFileSync(filePath);
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.setHeader('Content-Type', existing.photoUrl?.endsWith('.png') ? 'image/png' : existing.photoUrl?.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
    res.send(bytes);
  } catch (e) {
    res.status(500).json({ code: 'PHOTO_GET_ERROR', message: (e as Error).message });
  }
});

// DELETE /api/v1/members/:id/photo (v398): delete the physical file + clear
// photoUrl. Owner/editor role (edit_member).
app.delete('/api/v1/members/:id/photo', requireAuth, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const existing = await prisma.familyMember.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found' });
    const guard = await guardTreeAction(req.userId!, existing.treeId, 'edit_member');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const filePath = photoFilePath(existing);
    if (filePath !== null && fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // still clear photoUrl even if the file has already disappeared on its own
      }
    }
    const m = await prisma.familyMember.update({ where: { id: existing.id }, data: { photoUrl: null } });
    res.json({ ok: true, member: formatMember(m) });
  } catch (e) {
    res.status(500).json({ code: 'PHOTO_DELETE_ERROR', message: (e as Error).message });
  }
});

app.put('/api/v1/members/:id', requireAuth, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const existing = await prisma.familyMember.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found' });
    // v423-ac2b: RESN mutation lock fail-closed. LOCKED (and unknown verbatim
    // tokens) reject the edit.
    if (isResnLocked({ resnVerbatim: existing.resnVerbatim })) {
      return res.status(403).json({ code: 'MEMBER_LOCKED', message: 'Member is locked by privacy restriction (RESN LOCKED)' });
    }
    const guard = await guardTreeAction(req.userId!, existing.treeId, 'edit_member');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    // v393: validate haulOverrideDate when it is in the body. An empty string
    // means remove the override (fall back to deathDate). The format must be a
    // valid calendar YYYY-MM-DD, and the override is only valid on deceased members.
    if (Object.prototype.hasOwnProperty.call(req.body, 'haulOverrideDate')) {
      const v = req.body.haulOverrideDate;
      if (v !== null && v !== '') {
        if (typeof v !== 'string') {
          return res.status(422).json({ code: 'INVALID_HAUL_DATE', message: 'haulOverrideDate must be a YYYY-MM-DD string, empty string, or null' });
        }
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
        const valid = match !== null && (() => {
          const y = Number(match[1]); const mo = Number(match[2]); const d = Number(match[3]);
          if (mo < 1 || mo > 12 || d < 1) return false;
          const len = [31, (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
          return d <= len;
        })();
        if (!valid) {
          return res.status(422).json({ code: 'INVALID_HAUL_DATE', message: 'haulOverrideDate must be a valid calendar date in YYYY-MM-DD format' });
        }
        if (existing.isAlive) {
          return res.status(422).json({ code: 'HAUL_OVERRIDE_ON_LIVING', message: 'haulOverrideDate can only be set on deceased members' });
        }
      }
    }
    const m = await prisma.familyMember.update({
      where: { id: req.params.id },
      // Mass-assignment allowlist; values are passed through as is so the
      // v393 contract (empty string = remove the haul override) stays intact.
      // An empty birthDate is dropped so it does not become a 500 (DateTime column).
      data: (() => {
        const writable = pickWritable(req.body, MEMBER_WRITABLE_FIELDS);
        normalizeBirthDateField(writable);
        return writable as unknown as Prisma.FamilyMemberUncheckedUpdateInput;
      })(),
    });
    res.json(formatMember(m));
  } catch (e) {
    res.status(500).json({ code: 'MEMBER_ERROR', message: (e as Error).message });
  }
});

app.delete('/api/v1/members/:id', requireAuth, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const existing = await prisma.familyMember.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found' });
    // v423-ac2b: RESN mutation lock fail-closed. LOCKED (and unknown verbatim
    // tokens) reject the delete.
    if (isResnLocked({ resnVerbatim: existing.resnVerbatim })) {
      return res.status(403).json({ code: 'MEMBER_LOCKED', message: 'Member is locked by privacy restriction (RESN LOCKED)' });
    }
    const guard = await guardTreeAction(req.userId!, existing.treeId, 'delete_member');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const photoPath = photoFilePath(existing);
    if (photoPath !== null && fs.existsSync(photoPath)) {
      try {
        fs.unlinkSync(photoPath);
      } catch {
        // a photo file that disappeared on its own does not fail the member deletion
      }
    }
    await prisma.familyMember.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (e) {
    res.status(500).json({ code: 'MEMBER_ERROR', message: (e as Error).message });
  }
});

// ─── Consent ledger (per-member, S-06b-B, pure reducer in src/lib/consent) ───────────

// v431 AC2: consent audit trail (ConsentAuditEvent table, v424a pattern).
// appendAuditEvent is the only writer of that table (the gate in
// server/events.ts). The call is fire-and-forget: both validation and
// infrastructure failures are caught here, logged to the operational log,
// and NEVER fail the core consent operation; the ConsentRecord ledger row
// is the source of truth once the transaction commits (the
// safeEmitConsentEvent pattern below).
type ConsentAuditCaller = 'owner' | 'self';

function recordConsentAudit(params: {
  memberId: string;
  actorId: string;
  aksi: 'grant' | 'revoke' | 'regrant' | 'scope_change';
  scope: string;
  noop?: boolean;
  caller: ConsentAuditCaller;
}): void {
  void appendAuditEvent({
    memberId: params.memberId,
    actorUserId: params.actorId,
    aksi: params.aksi,
    scope: params.scope,
    policyVersion: CONSENT_AUDIT_POLICY_VERSION,
    // Both consent paths are REST endpoints today, so the source is
    // 'api'; the UI caller is not given a direct write path to the audit.
    sumber: 'api',
    noop: params.noop,
  }).catch((e: unknown) => {
    console.error('consent audit emission failed (ledger row kept):', e);
  });
}


app.get('/api/v1/members/:memberId/consent', requireAuth, async (req: AuthenticatedRequest<{ memberId: string }>, res) => {
  try {
    const m = await prisma.familyMember.findUnique({ where: { id: req.params.memberId } });
    if (!m) return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found' });
    const guard = await guardTreeAction(req.userId!, m.treeId, 'manage_invitations');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const rows = await prisma.consentRecord.findMany({
      where: { memberId: req.params.memberId },
      orderBy: { at: 'asc' },
    });
    const state = replayConsentState(rows);
    res.json({ records: state.records, granted: state.granted });
  } catch (e) {
    // S-06e: only an illegal ledger is a 409; broken infrastructure must
    // not masquerade as a domain conflict (matches sibling endpoints).
    if (e instanceof ConsentLedgerError) {
      return res.status(409).json({ code: 'CONSENT_INVALID_TRANSITION', message: e.message });
    }
    res.status(500).json({ code: 'CONSENT_ERROR', message: (e as Error).message });
  }
});

// v431 AC6: consent audit trail CSV export (Art 15(3)). Exactly the GET
// consent route above: 404 for a missing member, guardTreeAction manage_invitations
// owner-only. The pure reconstruct runs first (noop rows dropped) then the
// export module in src/lib/consent produces CRLF-sanitized CSV.
app.get('/api/v1/members/:memberId/consent/audit-export', requireAuth, async (req: AuthenticatedRequest<{ memberId: string }>, res) => {
  try {
    const m = await prisma.familyMember.findUnique({ where: { id: req.params.memberId } });
    if (!m) return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found' });
    const guard = await guardTreeAction(req.userId!, m.treeId, 'manage_invitations');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const rows = await prisma.consentAuditEvent.findMany({
      where: { memberId: req.params.memberId },
      orderBy: { at: 'asc' },
    });
    const csv = exportAuditCsv(reconstructAuditLedger(rows));
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', 'attachment; filename=consent-audit-' + m.id + '.csv');
    res.send(csv);
  } catch (e) {
    res.status(500).json({ code: 'AUDIT_EXPORT_ERROR', message: (e as Error).message });
  }
});

app.post('/api/v1/members/:memberId/consent', requireAuth, async (req: AuthenticatedRequest<{ memberId: string }>, res) => {
  try {
    const parsed = parseConsentBody(req.body ?? {});
    if (!parsed.ok) return res.status(400).json({ code: parsed.code, message: parsed.message });
    const m = await prisma.familyMember.findUnique({ where: { id: req.params.memberId } });
    if (!m) return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found' });
    const guard = await guardTreeAction(req.userId!, m.treeId, 'manage_invitations');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const now = new Date();
    const at = now.toISOString();
    // createRecord is pure input validation (note length, known action);
    // running it before the transaction keeps its failures a 400 without
    // duplicating any reducer logic.
    let record: ConsentRecord;
    try {
      record = createRecord(req.params.memberId, parsed.action, parsed.scope, at, parsed.note);
    } catch (e) {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: (e as Error).message });
    }
    // v424 phase 2a (ADR 0015): idempotent revoke semantics.
    // A POST revoke on a state with no active grant (never granted OR
    // already revoked) is a success no-op: 200 with the full response shape
    // (record, granted, privacyStatus), WITHOUT a new ledger row and WITHOUT
    // a privacyStatus change. `record` holds the last ledger record that
    // formed the current state (stable across repeat calls, not a fake record
    // with a new timestamp), null when the ledger is empty. The check stands after
    // createRecord validation so an invalid body stays 400; a full replay
    // still runs so a corrupt ledger stays 409 (S-06e
    // preserved); the pure reducer record.ts is unchanged.
    const noopRows = await prisma.consentRecord.findMany({
      where: { memberId: req.params.memberId },
      orderBy: { at: 'asc' },
    });
    const noopState = replayConsentState(noopRows);
    if (isIdempotentNoOpRevoke(parsed.action, noopState)) {
      const last = noopState.records[noopState.records.length - 1] ?? null;
      // v431 AC2: a no-op revoke still enters the audit trail (noop true) so
      // repeated withdrawal attempts remain visible without a new ledger
      // row; fire-and-forget, without touching the 200 response shape.
      recordConsentAudit({
        memberId: req.params.memberId,
        actorId: req.userId!,
        aksi: 'revoke',
        scope: parsed.scope,
        noop: true,
        caller: 'owner',
      });
      return res.status(200).json({
        record: last,
        granted: noopState.granted,
        privacyStatus: m.privacyStatus,
      });
    }
    // S-06e: ledger read, replay, and reducer validation happen INSIDE the
    // transaction, so validating state and writing the record commit or
    // roll back as one unit. This closes the race window where two
    // concurrent POSTs could both pass an out-of-transaction check and
    // then both write (double revoke, grant after revoke, ...).
    // The pure reducer (src/lib/consent) stays the single source of truth;
    // nothing is re-implemented here.
    const updated = await prisma.$transaction(async (tx) => {
      const rows = await tx.consentRecord.findMany({
        where: { memberId: req.params.memberId },
        orderBy: { at: 'asc' },
      });
      const state = replayConsentState(rows);
      const next = applyRecord(state, record);
      await tx.consentRecord.create({
        data: {
          id: record.id,
          memberId: record.memberId,
          action: record.action,
          scope: record.scope,
          note: record.note,
          at: now,
        },
      });
      const member = await tx.familyMember.update({
        where: { id: req.params.memberId },
        data: { privacyStatus: targetPrivacyStatus(parsed.action) },
      });
      return { member, granted: next.granted, last: next.records[next.records.length - 1] };
    });
    // v431 AC2: append-only audit trail via a single gate, fire-and-forget;
    // an audit failure must not fail the 201 built on top of a ledger row
    // that has already committed (the safeEmitConsentEvent pattern).
    recordConsentAudit({
      memberId: req.params.memberId,
      actorId: req.userId!,
      aksi: parsed.action,
      scope: parsed.scope,
      caller: 'owner',
    });
    // S-09a-ii: the ledger row is committed, so the audit fact and the
    // owner notifications are emitted here. Emission failures are
    // contained by the catch below and must never fail the POST: the
    // consent decision is already recorded in the ledger, and the
    // member-facing contract answers 201 on the strength of that row.
    // The owner lookup is inside the same guarded block: a failing
    // audience query is an emission failure, not a consent failure.
    try {
      const owners = await activeTreeOwnerIds(m.treeId, req.userId!);
      const emitResult = await safeEmitConsentEvent(
        { record, treeId: m.treeId, actorId: req.userId!, owners },
        consentEventSink,
      );
      if (!emitResult.ok) {
        // Logged for operations, swallowed for the caller: the ledger row
        // is the source of truth and the audit store is downstream.
        console.error('consent event emission failed (ledger row kept):', emitResult.error);
      }
    } catch (emitError) {
      console.error('consent event emission failed (ledger row kept):', emitError);
    }
    res.status(201).json({
      record: updated.last,
      granted: updated.granted,
      privacyStatus: updated.member.privacyStatus,
    });
  } catch (e) {
    // S-06e: a reducer rejection is a domain conflict (409); anything else
    // is an infrastructure failure and answers 500 like sibling endpoints.
    if (e instanceof ConsentLedgerError) {
      return res.status(409).json({ code: 'CONSENT_INVALID_TRANSITION', message: e.message });
    }
    res.status(500).json({ code: 'CONSENT_ERROR', message: (e as Error).message });
  }
});


// ─── Consent self-service (v408, VISION gap 3: the data subject manages their own consent) ───
// One ledger write pass still runs on the pure reducer; this route ONLY
// adds the self access decision (User email vs member email, the
// viewer-relation.ts pattern) before reusing the owner POST flow as is.
// 403 SELF_ONLY is intentionally identical for every rejection so it does not
// leak whether the member exists (v261-i anti-enumeration pattern).

app.post('/api/v1/members/:memberId/consent/self', requireAuth, async (req: AuthenticatedRequest<{ memberId: string }>, res) => {
  try {
    const [viewer, m] = await Promise.all([
      prisma.user.findUnique({ where: { id: req.userId! }, select: { email: true } }),
      prisma.familyMember.findUnique({ where: { id: req.params.memberId } }),
    ]);
    if (!m) return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found' });
    const access = resolveSelfConsentAccess({
      viewerEmail: viewer?.email ?? null,
      memberEmail: m.email,
      memberId: m.id,
      targetMemberId: req.params.memberId,
    });
    if (!access.ok) {
      console.error('consent self-service denied:', access.reason, { memberId: req.params.memberId, userId: req.userId });
      return res.status(403).json({ code: 'SELF_ONLY', message: 'Consent self-service is limited to the data subject themselves' });
    }
    const parsed = parseConsentBody(req.body ?? {});
    if (!parsed.ok) return res.status(400).json({ code: parsed.code, message: parsed.message });
    const now = new Date();
    const at = now.toISOString();
    let record: ConsentRecord;
    try {
      record = createRecord(req.params.memberId, parsed.action, parsed.scope, at, parsed.note);
    } catch (e) {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: (e as Error).message });
    }
    // v424 phase 2a (ADR 0015): idempotent no-op revoke, exactly the owner POST
    // semantics; the self path must not be stricter than the owner path so a
    // data subject's consent withdrawal is equally easy (GDPR Art 7).
    const noopRows = await prisma.consentRecord.findMany({
      where: { memberId: req.params.memberId },
      orderBy: { at: 'asc' },
    });
    const noopState = replayConsentState(noopRows);
    if (isIdempotentNoOpRevoke(parsed.action, noopState)) {
      const last = noopState.records[noopState.records.length - 1] ?? null;
      // v431 AC2: audit no-op revoke on the self path, exactly the owner path
      // semantics (ADR 0015); actorUserId remains the calling data subject.
      recordConsentAudit({
        memberId: req.params.memberId,
        actorId: req.userId!,
        aksi: 'revoke',
        scope: parsed.scope,
        noop: true,
        caller: 'self',
      });
      return res.status(200).json({
        record: last,
        granted: noopState.granted,
        privacyStatus: m.privacyStatus,
      });
    }
    // Ledger transaction identical to the owner POST (S-06e): replay, applyRecord,
    // create ledger row, and update privacyStatus commit as one unit.
    const updated = await prisma.$transaction(async (tx) => {
      const rows = await tx.consentRecord.findMany({
        where: { memberId: req.params.memberId },
        orderBy: { at: 'asc' },
      });
      const state = replayConsentState(rows);
      const next = applyRecord(state, record);
      await tx.consentRecord.create({
        data: {
          id: record.id,
          memberId: record.memberId,
          action: record.action,
          scope: record.scope,
          note: record.note,
          at: now,
        },
      });
      const member = await tx.familyMember.update({
        where: { id: req.params.memberId },
        data: { privacyStatus: targetPrivacyStatus(parsed.action) },
      });
      return { member, granted: next.granted, last: next.records[next.records.length - 1] };
    });
    // v431 AC2: audit trail on the self path, identical to the owner path;
    // actorUserId = the calling data subject, fire-and-forget.
    recordConsentAudit({
      memberId: req.params.memberId,
      actorId: req.userId!,
      aksi: parsed.action,
      scope: parsed.scope,
      caller: 'self',
    });
    // Emit the audit to owners with actorId = the data subject itself (honest,
    // no owner spoofing). An emission failure does not fail the POST: the ledger
    // row is the source of truth (the existing owner POST pattern).
    try {
      const owners = await activeTreeOwnerIds(m.treeId, req.userId!);
      const emitResult = await safeEmitConsentEvent(
        { record, treeId: m.treeId, actorId: req.userId!, owners },
        consentEventSink,
      );
      if (!emitResult.ok) {
        console.error('consent event emission failed (ledger row kept):', emitResult.error);
      }
    } catch (emitError) {
      console.error('consent event emission failed (ledger row kept):', emitError);
    }
    res.status(201).json({
      record: updated.last,
      granted: updated.granted,
      privacyStatus: updated.member.privacyStatus,
    });
  } catch (e) {
    if (e instanceof ConsentLedgerError) {
      return res.status(409).json({ code: 'CONSENT_INVALID_TRANSITION', message: e.message });
    }
    res.status(500).json({ code: 'CONSENT_ERROR', message: (e as Error).message });
  }
});

// ─── Consent self-service read (v409, VISION gap 3: data subject READ path) ───
// Access guard identical to POST /consent/self: resolveSelfConsentAccess reused
// as is, 403 SELF_ONLY identical for every rejection so it does not
// leak whether the member exists (v261-i anti-enumeration pattern).

app.get('/api/v1/consent/self/members', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const viewer = await prisma.user.findUnique({ where: { id: req.userId! }, select: { email: true } });
    const email = (viewer?.email ?? '').trim().toLowerCase();
    if (email.length === 0) return res.json({ members: [] });
    // Normalize email on the application side (viewer-relation.ts pattern): candidates
    // are compared after trim+lowercase to stay consistent with the other self guards;
    // the response only includes members owned by the caller themselves.
    const candidates = await prisma.familyMember.findMany({
      where: { email: { not: null } },
      select: { id: true, treeId: true, email: true },
    });
    const mine = candidates.filter((c) => (c.email ?? '').trim().toLowerCase() === email);
    const members = await Promise.all(
      mine.map(async (c) => {
        const [rows, tree] = await Promise.all([
          prisma.consentRecord.findMany({ where: { memberId: c.id }, orderBy: { at: 'asc' } }),
          prisma.familyTree.findUnique({ where: { id: c.treeId }, select: { name: true } }),
        ]);
        const state = replayConsentState(rows);
        const last = state.records[state.records.length - 1] ?? null;
        return {
          memberId: c.id,
          treeId: c.treeId,
          treeName: tree?.name ?? '',
          granted: state.granted,
          lastAction: last?.action ?? null,
          lastAt: last?.at ?? null,
        };
      }),
    );
    res.json({ members });
  } catch (e) {
    res.status(500).json({ code: 'CONSENT_ERROR', message: (e as Error).message });
  }
});

app.get('/api/v1/members/:memberId/consent/self', requireAuth, async (req: AuthenticatedRequest<{ memberId: string }>, res) => {
  try {
    const [viewer, m] = await Promise.all([
      prisma.user.findUnique({ where: { id: req.userId! }, select: { email: true } }),
      prisma.familyMember.findUnique({ where: { id: req.params.memberId } }),
    ]);
    if (!m) return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found' });
    const access = resolveSelfConsentAccess({
      viewerEmail: viewer?.email ?? null,
      memberEmail: m.email,
      memberId: m.id,
      targetMemberId: req.params.memberId,
    });
    if (!access.ok) {
      console.error('consent self-service denied:', access.reason, { memberId: req.params.memberId, userId: req.userId });
      return res.status(403).json({ code: 'SELF_ONLY', message: 'Consent self-service is limited to the data subject themselves' });
    }
    const rows = await prisma.consentRecord.findMany({
      where: { memberId: req.params.memberId },
      orderBy: { at: 'asc' },
    });
    const state = replayConsentState(rows);
    res.json({ records: state.records, granted: state.granted });
  } catch (e) {
    if (e instanceof ConsentLedgerError) {
      return res.status(409).json({ code: 'CONSENT_INVALID_TRANSITION', message: e.message });
    }
    res.status(500).json({ code: 'CONSENT_ERROR', message: (e as Error).message });
  }
});

// GET /api/v1/members/:memberId/consent/self/events (v411 AC1): the full
// consent ledger history of the data subject, ordered by at ascending. Guard identical
// to GET /consent/self: resolveSelfConsentAccess reused as is, 403
// SELF_ONLY identical for every reason without leaking the member, 404 NOT_FOUND.
app.get('/api/v1/members/:memberId/consent/self/events', requireAuth, async (req: AuthenticatedRequest<{ memberId: string }>, res) => {
  try {
    const [viewer, m] = await Promise.all([
      prisma.user.findUnique({ where: { id: req.userId! }, select: { email: true } }),
      prisma.familyMember.findUnique({ where: { id: req.params.memberId } }),
    ]);
    if (!m) return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found' });
    const access = resolveSelfConsentAccess({
      viewerEmail: viewer?.email ?? null,
      memberEmail: m.email,
      memberId: m.id,
      targetMemberId: req.params.memberId,
    });
    if (!access.ok) {
      console.error('consent self-service denied:', access.reason, { memberId: req.params.memberId, userId: req.userId });
      return res.status(403).json({ code: 'SELF_ONLY', message: 'Consent self-service is limited to the data subject themselves' });
    }
    const rows = await prisma.consentRecord.findMany({
      where: { memberId: req.params.memberId },
      orderBy: { at: 'asc' },
    });
    res.json({ records: rows });
  } catch (e) {
    if (e instanceof ConsentLedgerError) {
      return res.status(409).json({ code: 'CONSENT_INVALID_TRANSITION', message: e.message });
    }
    res.status(500).json({ code: 'CONSENT_ERROR', message: (e as Error).message });
  }
});

// ─── Erasure (S-09b-vi-ii-b, Express adapter wiring to the live server) ───────────

/**
 * Per-member authorization for the consent self-service routes (erasure and
 * withdrawal). Before this fix the three routes were mounted WITHOUT
 * authentication, so anyone could trigger or read the erasure status
 * of any member. Rule: tree owner/editor (manage_invitations,
 * same as the owner consent path) OR the data subject itself (User email
 * == member email, using the pure resolver resolveSelfConsentAccess).
 */
async function guardMemberSubjectOrOwner(
  req: AuthenticatedRequest<{ memberId: string }>,
  res: express.Response,
  next: express.NextFunction,
): Promise<void> {
  try {
    const memberId = String(req.params.memberId ?? '');
    const member = await prisma.familyMember.findUnique({
      where: { id: memberId },
      select: { id: true, treeId: true, email: true },
    });
    if (!member) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found' });
      return;
    }
    const role = await resolveTreeRole(req.userId!, member.treeId);
    if (role !== null && canPerformTreeAction(role, 'manage_invitations')) {
      next();
      return;
    }
    const account = await prisma.user.findUnique({ where: { id: req.userId! }, select: { email: true } });
    const access = resolveSelfConsentAccess({
      viewerEmail: account?.email ?? '',
      memberEmail: member.email,
      memberId: member.id,
      targetMemberId: memberId,
    });
    if (access.ok) {
      next();
      return;
    }
    // 403 without leaking whether the member exists (v261-i anti-enumeration).
    res.status(403).json({ code: 'FORBIDDEN_MEMBER', message: 'You may only access your own consent records' });
  } catch {
    res.status(500).json({ code: 'CONSENT_GUARD_ERROR', message: 'Failed to check member access' });
  }
}

// Express middleware is typed RequestHandler; requireAuth/guard use
// AuthenticatedRequest (userId) so an explicit cast is needed when
// handed as an array (array position disables param bivariance).
const consentRouteGuards = [requireAuth, guardMemberSubjectOrOwner] as unknown as express.RequestHandler[];

createErasureExpressAdapter({ app, prisma, authorize: consentRouteGuards });

createWithdrawalExpressAdapter({ app, prisma, authorize: consentRouteGuards });

createErasurePurgeScheduler({ prisma });
createConsentNotificationScheduler({ prisma });

// ─── Relationships (per-tree scoped, P2-3 AC-6) ───────────

app.get('/api/v1/trees/:treeId/relationships', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    // v412 phase 1 relationship-based privacy: owner and editor receive the
    // full list with no filter; the viewer role is filtered through the pure
    // relationshipVisibility module with a per-member decision, v261-i pattern
    // (User email vs FamilyMember.email, resolveViewerRelation reuse).
    if (guard.role !== 'owner' && guard.role !== 'editor') {
      const [rels, members, viewer] = await Promise.all([
        prisma.familyRelationship.findMany({ where: { treeId: req.params.treeId } }),
        prisma.familyMember.findMany({
          where: { treeId: req.params.treeId },
          select: { id: true, treeId: true, email: true, isAlive: true, privacyStatus: true },
        }),
        prisma.user.findUnique({ where: { id: req.userId! }, select: { email: true } }),
      ]);
      const viewerRelationInput = {
        viewerEmail: viewer?.email ?? null,
        members: members.map((m) => ({ id: m.id, email: m.email })),
        relationships: rels.map((r) => ({ memberId: r.memberId, relatedId: r.relatedId, type: r.type })),
      };
      const visibilityByMemberId: Record<string, MemberVisibilityDecision> = {};
      for (const m of members) {
        const relation = resolveViewerRelation({ ...viewerRelationInput, targetMemberId: m.id });
        // Minimal RedactableMember shape for applyMemberVisibility; only its
        // decision is used (full/name-only/hidden), and the name-only
        // payload body never reaches the response.
        const minimal = {
          id: m.id,
          treeId: m.treeId,
          name: '',
          isAlive: m.isAlive,
          privacyStatus: m.privacyStatus,
          generation: null,
          gender: null,
        };
        const decision = applyMemberVisibility(minimal, relation);
        visibilityByMemberId[m.id] =
          decision === null ? 'hidden' : decision === minimal ? 'full' : 'name-only';
      }
      const visible = filterRelationshipsForViewer({
        visibilityByMemberId,
        relationships: rels,
      });
      // Ordinary success response with no original-count indicator (anti-enumeration):
      // the viewer is not told that any relationship was dropped.
      return res.json(visible.map((r) => formatRelationship(r)));
    }
    const rels = await prisma.familyRelationship.findMany({ where: { treeId: req.params.treeId } });
    res.json(rels.map((r) => formatRelationship(r)));
  } catch (e) {
    res.status(500).json({ code: 'RELATIONSHIP_ERROR', message: (e as Error).message });
  }
});

app.post('/api/v1/trees/:treeId/relationships', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'create_relationship');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    // Mass-assignment guard: only the three contract columns may be written,
    // and both relationship ends must be members of the same tree (BOLA).
    const body = pickWritable(req.body, RELATIONSHIP_WRITABLE_FIELDS);
    const memberId = typeof body.memberId === 'string' ? body.memberId : '';
    const relatedId = typeof body.relatedId === 'string' ? body.relatedId : '';
    const type = body.type;
    if (memberId === '' || relatedId === '') {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'memberId and relatedId are required' });
    }
    if (memberId === relatedId) {
      return res.status(422).json({ code: 'SELF_RELATIONSHIP', message: 'A member cannot be related to itself' });
    }
    if (typeof type !== 'string' || !(RELATIONSHIP_TYPES as readonly string[]).includes(type)) {
      return res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: `type must be one of: ${RELATIONSHIP_TYPES.join(', ')}`,
      });
    }
    const ends = await prisma.familyMember.findMany({
      where: { id: { in: [memberId, relatedId] } },
      select: { id: true, treeId: true },
    });
    const inTree = new Set(ends.filter((m) => m.treeId === req.params.treeId).map((m) => m.id));
    if (!inTree.has(memberId) || !inTree.has(relatedId)) {
      return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found in this tree' });
    }
    const r = await prisma.familyRelationship.create({
      data: {
        treeId: req.params.treeId,
        memberId,
        relatedId,
        type,
      } as Prisma.FamilyRelationshipUncheckedCreateInput,
    });
    res.status(201).json(formatRelationship(r));
  } catch (e) {
    res.status(500).json({ code: 'RELATIONSHIP_ERROR', message: (e as Error).message });
  }
});

app.delete('/api/v1/relationships/:id', requireAuth, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const existing = await prisma.familyRelationship.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ code: 'NOT_FOUND', message: 'Relationship not found' });
    const guard = await guardTreeAction(req.userId!, existing.treeId, 'delete_relationship');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    await prisma.familyRelationship.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (e) {
    res.status(500).json({ code: 'RELATIONSHIP_ERROR', message: (e as Error).message });
  }
});

// ─── Comments (v415, Pillar 2 family collaboration) ─────────
// Comments on a FamilyMember profile. POST needs edit_member (owner or
// editor), GET needs only view_tree, DELETE is for the author or the tree owner.

const COMMENT_BODY_MAX = 2000;
const COMMENT_PAGE_DEFAULT = 20;
const COMMENT_PAGE_MAX = 50;

function formatComment(c: { id: string; memberId: string; userId: string; body: string; createdAt: Date }, userName?: string) {
  return {
    id: c.id,
    memberId: c.memberId,
    userId: c.userId,
    body: c.body,
    createdAt: c.createdAt.toISOString(),
    ...(userName !== undefined ? { userName } : {}),
  };
}

app.post('/api/v1/members/:memberId/comments', requireAuth, async (req: AuthenticatedRequest<{ memberId: string }>, res) => {
  try {
    const member = await prisma.familyMember.findUnique({ where: { id: req.params.memberId } });
    if (!member) return res.status(404).json({ code: 'MEMBER_NOT_FOUND', message: 'Member not found' });
    const guard = await guardTreeAction(req.userId!, member.treeId, 'edit_member');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const raw = (req.body ?? {}) as { body?: unknown };
    const body = typeof raw.body === 'string' ? raw.body.trim() : '';
    if (body.length < 1 || body.length > COMMENT_BODY_MAX) {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: `body is required, 1..${COMMENT_BODY_MAX} characters` });
    }
    const comment = await prisma.comment.create({
      data: { treeId: member.treeId, memberId: member.id, userId: req.userId!, body },
    });
    res.status(201).json({ comment: formatComment(comment) });
  } catch (e) {
    res.status(500).json({ code: 'COMMENT_ERROR', message: (e as Error).message });
  }
});

app.get('/api/v1/members/:memberId/comments', requireAuth, async (req: AuthenticatedRequest<{ memberId: string }>, res) => {
  try {
    const member = await prisma.familyMember.findUnique({ where: { id: req.params.memberId } });
    if (!member) return res.status(404).json({ code: 'MEMBER_NOT_FOUND', message: 'Member not found' });
    const guard = await guardTreeAction(req.userId!, member.treeId, 'view_tree');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const raw = req.query as { after?: string; limit?: string };
    const limitParsed = Number.parseInt(raw.limit ?? '', 10);
    const limit = Number.isFinite(limitParsed) && limitParsed > 0
      ? Math.min(limitParsed, COMMENT_PAGE_MAX)
      : COMMENT_PAGE_DEFAULT;
    // Cursor: keyset (createdAt, id) desc. `after` holds base64 of
    // "createdAtISO|id" from the nextCursor of the previous page.
    let cursor: { createdAt: Date; id: string } | null = null;
    if (raw.after) {
      let decoded: string;
      try {
        decoded = Buffer.from(raw.after, 'base64').toString('utf8');
      } catch {
        return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'invalid after cursor' });
      }
      const sep = decoded.lastIndexOf('|');
      const iso = sep > 0 ? decoded.slice(0, sep) : '';
      const idPart = sep > 0 ? decoded.slice(sep + 1) : '';
      const d = new Date(iso);
      if (!iso || !idPart || Number.isNaN(d.getTime())) {
        return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'invalid after cursor' });
      }
      cursor = { createdAt: d, id: idPart };
    }
    const rows = await prisma.comment.findMany({
      where: {
        memberId: member.id,
        ...(cursor
          ? { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: { user: { select: { name: true } } },
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];
    const nextCursor = hasMore && last
      ? Buffer.from(`${last.createdAt.toISOString()}|${last.id}`, 'utf8').toString('base64')
      : null;
    res.json({ comments: page.map((c) => formatComment(c, c.user.name)), nextCursor });
  } catch (e) {
    res.status(500).json({ code: 'COMMENT_ERROR', message: (e as Error).message });
  }
});

app.delete('/api/v1/comments/:commentId', requireAuth, async (req: AuthenticatedRequest<{ commentId: string }>, res) => {
  try {
    const comment = await prisma.comment.findUnique({ where: { id: req.params.commentId } });
    if (!comment) return res.status(404).json({ code: 'COMMENT_NOT_FOUND', message: 'Comment not found' });
    if (comment.userId !== req.userId) {
      const role = await resolveTreeRole(req.userId!, comment.treeId);
      if (role !== 'owner') {
        return res.status(403).json({ code: 'FORBIDDEN', message: 'Only the author or a tree owner can delete this comment' });
      }
    }
    await prisma.comment.delete({ where: { id: comment.id } });
    res.status(204).send();
  } catch (e) {
    res.status(500).json({ code: 'COMMENT_ERROR', message: (e as Error).message });
  }
});

// ─── Public share links (GAP #4, ADR 0010) ───────────────
//
// Read-only public access to one tree through a TreeShareLink row.
// Three surfaces share one resolver: the JSON payload, the dynamic OG
// image, and a minimal preview page with Open Graph meta tags. Every
// surface is rate limited (fixed window per IP+token, ADR 0010) before
// any database work, so hammering dies at the brake. The payload comes
// only from buildPublicTreePayload, which routes every member through
// the phase 1 export privacy gate: living members, and members whose
// life or consent status is NULL or ambiguous, are treated as living
// and redacted; contact fields are dropped for everyone.
//
// Management endpoints (S-05): LIST and REVOKE for the tree owner,
// backed by the pure helpers in src/lib/share/manage.ts. The public
// resolver consults the same resolveShareAccess gate, so a revoked
// link stops being served on all three surfaces at once.

import { FixedWindowRateLimiter } from '../src/lib/share/rate-limit';
import { buildPublicTreePayload } from '../src/lib/share/public-tree';
import {
  SHARE_PASSWORD_MAX_LENGTH,
  SHARE_PASSWORD_MIN_LENGTH,
  hashSharePassword,
  isValidSharePassword,
  verifySharePassword,
} from '../src/lib/share/password';
import { generateShareToken } from '../src/lib/share/token';
import { buildShareOgImageSvg, escapeXmlText } from '../src/lib/share/og-image';
import { buildOgImageResponse, resolveOgFormat } from '../src/lib/share/og-raster';
import {
  SHARE_ACCESS_HTTP,
  buildShareLinkList,
  formatShareLinkSummary,
  maskShareToken,
  resolveShareAccess,
  type ShareAccessError,
} from '../src/lib/share/manage';

// Password guessing gets the tightest budget; plain reads and OG fetches
// are courtesy brakes against hammering, not quotas.
const shareReadLimiter = new FixedWindowRateLimiter({ limit: 30, windowMs: 60_000 });
const shareOgLimiter = new FixedWindowRateLimiter({ limit: 60, windowMs: 60_000 });
const sharePasswordLimiter = new FixedWindowRateLimiter({ limit: 10, windowMs: 60_000 });

function shareRateKey(req: express.Request<{ token: string }>, purpose: string): string {
  return `${req.ip ?? 'unknown'}|${req.params.token}|${purpose}`;
}

function sendShareRateLimited(res: express.Response, retryAfterSeconds: number): express.Response {
  res.set('Retry-After', String(retryAfterSeconds));
  return res.status(429).json({ code: 'SHARE_RATE_LIMITED', message: 'Too many requests; retry later' });
}

// The exact member columns the public builder may see. Selecting this
// list (and nothing else) is the second fence after the builder itself:
// notes, email, phone, and location can never reach the response even
// by accident.
const SHARE_MEMBER_SELECT = {
  id: true,
  name: true,
  nickname: true,
  birthDate: true,
  deathDate: true,
  birthPlace: true,
  profession: true,
  education: true,
  gender: true,
  sexGed: true,
  isAlive: true,
  privacyStatus: true,
  generation: true,
} as const;

type ShareLinkRow = {
  id: string;
  treeId: string;
  mode: string;
  passwordHash: string | null;
  revokedAt: Date | null;
};

type ShareFailure = { error: ShareAccessError };

/**
 * Resolves one share token into the link row plus the raw tree data the
 * public builder consumes. Unknown token and unknown tree answer the
 * same 404 so probing tokens learns nothing about tree ids; a revoked
 * link answers 410 on every public surface (S-05).
 */
async function loadShareContext(token: string): Promise<
  ShareFailure
  | {
      link: ShareLinkRow;
      tree: { name: string; description: string | null; generationCount: number };
      members: Array<{ id: string; name: string; nickname: string | null; birthDate: string | null; deathDate: string | null; birthPlace: string | null; profession: string | null; education: string | null; gender: string | null; isAlive: boolean; privacyStatus: string | null; generation: number }>;
      relationships: Array<{ memberId: string; relatedId: string; type: string }>;
    }
> {
  const link = await prisma.treeShareLink.findUnique({
    where: { token },
    select: { id: true, treeId: true, mode: true, passwordHash: true, revokedAt: true },
  });
  const tree = link
    ? await prisma.familyTree.findUnique({
        where: { id: link.treeId },
        select: { name: true, description: true, generationCount: true },
      })
    : null;
  const access = resolveShareAccess(link, tree);
  if ('error' in access) return access;

  const members = await prisma.familyMember.findMany({
    where: { treeId: access.link.treeId },
    select: SHARE_MEMBER_SELECT,
  });
  const relationships = await prisma.familyRelationship.findMany({
    where: { treeId: access.link.treeId },
    select: { memberId: true, relatedId: true, type: true },
  });
  return {
    link: access.link as ShareLinkRow,
    tree: access.tree,
    // ShareSourceMember (src/lib/share/public-tree) uses a string birthDate;
    // the Prisma DateTime column is converted at this boundary.
    members: members.map((m) => ({ ...m, birthDate: isoDateOnly(m.birthDate) })),
    relationships,
  };
}

function shareFailureResponse(res: express.Response, failure: ShareFailure): express.Response {
  return res
    .status(SHARE_ACCESS_HTTP[failure.error])
    .json({ code: failure.error, message: failure.error === 'SHARE_REVOKED' ? 'This share link has been revoked' : 'Share link not found' });
}

app.get('/api/v1/share/:token', async (req: express.Request<{ token: string }>, res) => {
  const read = shareReadLimiter.check(shareRateKey(req, 'read'));
  if (!read.allowed) return sendShareRateLimited(res, read.retryAfterSeconds);

  try {
    const context = await loadShareContext(req.params.token);
    if ('error' in context) return shareFailureResponse(res, context);
    const { link, tree, members, relationships } = context;

    if (link.mode === 'password') {
      const attempt = sharePasswordLimiter.check(shareRateKey(req, 'password'));
      if (!attempt.allowed) return sendShareRateLimited(res, attempt.retryAfterSeconds);
      const header = req.header('x-share-password');
      if (header === undefined || header === '') {
        return res.status(401).json({ code: 'SHARE_PASSWORD_REQUIRED', message: 'This share link requires a password' });
      }
      const ok = link.passwordHash !== null && await verifySharePassword(header, link.passwordHash);
      if (!ok) {
        return res.status(401).json({ code: 'SHARE_PASSWORD_INVALID', message: 'Incorrect share password' });
      }
    }

    await prisma.treeShareLink.update({ where: { id: link.id }, data: { lastUsedAt: new Date() } });
    res.json({
      link: { mode: link.mode },
      payload: buildPublicTreePayload(
        { name: tree.name, description: tree.description, generationCount: tree.generationCount },
        members,
        relationships,
      ),
    });
  } catch (e) {
    res.status(500).json({ code: 'SHARE_ERROR', message: (e as Error).message });
  }
});

app.get('/api/v1/share/:token/og-image', async (req: express.Request<{ token: string }>, res) => {
  const og = shareOgLimiter.check(shareRateKey(req, 'og'));
  if (!og.allowed) return sendShareRateLimited(res, og.retryAfterSeconds);

  // ADR 0010 raster upgrade: SHARE_OG_FORMAT=png swaps the v1 SVG
  // response for a rasterized PNG of the same builder output. Default
  // (unset or any other value) is byte-identical to v1.
  const ogFormat = resolveOgFormat(process.env.SHARE_OG_FORMAT);

  try {
    const context = await loadShareContext(req.params.token);
    if ('error' in context) return shareFailureResponse(res, context);

    // A password link keeps its tree name out of crawler previews: the
    // OG route cannot demand a request header, so it renders the generic
    // title instead of leaking the name (ADR 0010).
    const isPublic = context.link.mode !== 'password';
    const svg = buildShareOgImageSvg({
      title: isPublic ? context.tree.name : 'A shared family tree',
      subtitle: 'Stemmagraph',
    });
    const image = await buildOgImageResponse(svg, ogFormat);
    res.set('Content-Type', image.contentType);
    res.set('Cache-Control', 'public, max-age=300');
    return res.send(image.body);
  } catch (e) {
    res.status(500).json({ code: 'SHARE_ERROR', message: (e as Error).message });
  }
});

// Minimal preview document for crawlers and manual QA: Open Graph and
// Twitter meta tags plus a plain-text fallback. Same generic-title rule
// as the OG image for password links.
app.get('/api/v1/share/:token/preview', async (req: express.Request<{ token: string }>, res) => {
  const og = shareOgLimiter.check(shareRateKey(req, 'preview'));
  if (!og.allowed) return sendShareRateLimited(res, og.retryAfterSeconds);

  try {
    const context = await loadShareContext(req.params.token);
    if ('error' in context) return shareFailureResponse(res, context);
    const isPublic = context.link.mode !== 'password';
    const title = isPublic ? context.tree.name : 'A shared family tree';
    const description = isPublic && context.tree.description
      ? context.tree.description
      : 'A family tree shared on Stemmagraph.';
    const origin = `${req.protocol}://${req.get('host') ?? ''}`;
    const imageUrl = `${origin}/api/v1/share/${encodeURIComponent(req.params.token)}/og-image`;

    const html = [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '<meta charset="utf-8">',
      `<title>${escapeXmlText(title)}</title>`,
      `<meta property="og:type" content="website">`,
      `<meta property="og:title" content="${escapeXmlText(title)}">`,
      `<meta property="og:description" content="${escapeXmlText(description)}">`,
      `<meta property="og:image" content="${escapeXmlText(imageUrl)}">`,
      `<meta name="twitter:card" content="summary_large_image">`,
      `<meta name="twitter:title" content="${escapeXmlText(title)}">`,
      `<meta name="twitter:description" content="${escapeXmlText(description)}">`,
      `<meta name="twitter:image" content="${escapeXmlText(imageUrl)}">`,
      '</head>',
      '<body>',
      `<h1>${escapeXmlText(title)}</h1>`,
      `<p>${escapeXmlText(description)}</p>`,
      '</body>',
      '</html>',
    ].join('');
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=300');
    res.send(html);
  } catch (e) {
    res.status(500).json({ code: 'SHARE_ERROR', message: (e as Error).message });
  }
});

// ─── Share link management (S-05, ADR 0010) ──────────────
//
// Owner-only surface over the same rows the public resolver reads.
// Every token leaves these endpoints masked (prefix + suffix, the
// ADR 0004 comment discipline at the invitation section): the full
// token was shown once at creation and is never reconstructed here.
// Revocation is a soft stamp, so an old link stays explainable; the
// public gate above answers 410 for any stamped row.

app.get('/api/v1/trees/:treeId/share-links', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'manage_share_links');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const links = await prisma.treeShareLink.findMany({
      where: { treeId: req.params.treeId },
      orderBy: { createdAt: 'desc' },
    });
    // buildShareLinkList re-filters by treeId and masks every token; the
    // select above already scopes to the tree, this is the second fence.
    res.json({ shareLinks: buildShareLinkList(links, req.params.treeId) });
  } catch (e) {
    res.status(500).json({ code: 'SHARE_ERROR', message: (e as Error).message });
  }
});

app.post('/api/v1/share-links/:id/revoke', requireAuth, async (req: AuthenticatedRequest<{ id: string }>, res) => {
  try {
    const link = await prisma.treeShareLink.findUnique({ where: { id: req.params.id } });
    if (!link) return res.status(404).json({ code: 'SHARE_LINK_NOT_FOUND', message: 'Share link not found' });
    const guard = await guardTreeAction(req.userId!, link.treeId, 'manage_share_links');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    if (link.revokedAt !== null) {
      return res.status(409).json({ code: 'SHARE_LINK_ALREADY_REVOKED', message: 'This share link has already been revoked' });
    }
    // Soft revoke: the stamp flips state everywhere at once; no delete.
    const updated = await prisma.treeShareLink.update({
      where: { id: link.id },
      data: { revokedAt: new Date() },
    });
    res.json({ shareLink: formatShareLinkSummary(updated) });
  } catch (e) {
    res.status(500).json({ code: 'SHARE_ERROR', message: (e as Error).message });
  }
});

// Creation (S-05b): the one endpoint that answers with the full token,
// exactly once, same discipline as invitations (ADR 0004). Every later
// surface (list, revoke) reads the masked form through manage.ts.
app.post('/api/v1/trees/:treeId/share-links', requireAuth, async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
  try {
    const guard = await guardTreeAction(req.userId!, req.params.treeId, 'manage_share_links');
    if (!guard.ok) return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
    const body = (req.body ?? {}) as { mode?: unknown; password?: unknown };
    if (body.mode !== 'public' && body.mode !== 'password') {
      return res.status(400).json({ code: 'VALIDATION_ERROR', message: "mode must be 'public' or 'password'" });
    }
    let passwordHash: string | null = null;
    if (body.mode === 'password') {
      // Public links ignore any stray password field entirely; password
      // links refuse anything outside the validated bounds pre-hash.
      if (!isValidSharePassword(body.password)) {
        return res.status(400).json({
          code: 'VALIDATION_ERROR',
          message: `password is required and must be ${SHARE_PASSWORD_MIN_LENGTH}-${SHARE_PASSWORD_MAX_LENGTH} characters`,
        });
      }
      passwordHash = await hashSharePassword(body.password);
    }
    const token = generateShareToken();
    const created = await prisma.treeShareLink.create({
      data: {
        treeId: req.params.treeId,
        token,
        mode: body.mode,
        passwordHash,
      },
    });
    // The full token leaves the server exactly once, here. Everything the
    // client keeps afterwards is the masked form below.
    res.status(201).json({
      id: created.id,
      treeId: created.treeId,
      mode: created.mode,
      token,
      state: 'active' as const,
      tokenMasked: maskShareToken(token),
      createdAt: created.createdAt.toISOString(),
    });
  } catch (e) {
    res.status(500).json({ code: 'SHARE_ERROR', message: (e as Error).message });
  }
});

// ─── Formatters ──────────────────────────────────────────

/**
 * Member/generation counts are computed from the member table, not from the
 * denormalized `FamilyTree.memberCount` / `generationCount` columns that are
 * never updated by member CRUD, onboarding template seeding, or
 * GEDCOM apply. As a result the dashboard showed "0 members" for a tree
 * that clearly contained people. One groupBy per request, always honest.
 */
async function withComputedTreeCounts(trees: FamilyTree[]): Promise<FamilyTree[]> {
  if (trees.length === 0) return trees;
  const rows = await prisma.familyMember.groupBy({
    by: ['treeId'],
    where: { treeId: { in: trees.map((t) => t.id) } },
    _count: { _all: true },
    _max: { generation: true },
  });
  const byTree = new Map(rows.map((row) => [row.treeId, row]));
  return trees.map((t) => {
    const row = byTree.get(t.id);
    return {
      ...t,
      memberCount: row?._count._all ?? 0,
      generationCount: row?._max.generation ?? 0,
    };
  });
}

function formatTree(t: FamilyTree, viewerRole?: TreeRole | null) {
  return {
    id: t.id,
    name: t.name,
    description: t.description,
    memberCount: t.memberCount,
    generationCount: t.generationCount,
    thumbnail: t.thumbnail,
    lastUpdated: t.updatedAt?.toISOString?.() ?? t.updatedAt,
    createdAt: t.createdAt?.toISOString?.() ?? t.createdAt,
    // The caller's role on this tree (P2-5): the UI uses it to offer the
    // change-review surfaces to owners and editors and none to viewers.
    role: viewerRole ?? null,
  };
}

function formatMember(m: FamilyMember) {
  return {
    id: m.id,
    treeId: m.treeId,
    name: m.name,
    nickname: m.nickname,
    birthDate: m.birthDate,
    deathDate: m.deathDate,
    haulOverrideDate: m.haulOverrideDate,
    birthPlace: m.birthPlace,
    currentLocation: m.currentLocation,
    profession: m.profession,
    education: m.education,
    gender: m.gender,
    sexGed: m.sexGed,
    associations: m.associations ?? undefined,
    photoUrl: m.photoUrl,
    email: m.email,
    phone: m.phone,
    isAlive: m.isAlive,
    generation: m.generation,
    maritalStatus: m.maritalStatus,
    notes: m.notes,
    createdAt: m.createdAt?.toISOString?.() ?? m.createdAt,
    updatedAt: m.updatedAt?.toISOString?.() ?? m.updatedAt,
  };
}

function formatRelationship(r: FamilyRelationship) {
  return {
    id: r.id,
    treeId: r.treeId,
    memberId: r.memberId,
    relatedId: r.relatedId,
    type: r.type,
  };
}

// ─── GEDCOM import preview dry-run (v417 phase 1) ──────────
//
// POST /api/v1/trees/:treeId/gedcom/preview
//
// Pure dry-run: the entire import pipeline (vendor g7 parse, import-gate,
// importPlan, importMergePlan, importPrivacyGate) runs in one
// request WITHOUT any database write; applyImportPlan is never
// called on this path. v275 guard pattern: 401 requireAuth, 404 missing tree,
// 403 FORBIDDEN_TREE non-owner (manage_membership owner-only).
//
// Multipart upload reuses the mini parser src/lib/photo/multipart.ts (the
// v398 photo upload pattern, no new dependency): file field `file`, extension
// .ged/.gdz, 10 MB limit (413 when larger). An invalid file is rejected 400
// with a stable error code, without a stack trace to the client.

/** GEDCOM preview upload size limit (v417 AC1 spec). */
const GEDCOM_PREVIEW_MAX_BYTES = 10 * 1024 * 1024;

/** Number of leading merge plan entries included in the response (v417 AC2 spec). */
const GEDCOM_PREVIEW_PLAN_LIMIT = 200;

/** Condensed shape of a merge plan entry for the preview response. */
interface GedcomPreviewPlanItem {
  source: 'INDI' | 'FAM';
  incomingXref: string | undefined;
  newInternalId: string | undefined;
  status: 'NEW' | 'MATCH_CANDIDATE' | 'SKIPPED';
  matchType?: 'EXID' | 'UID' | 'REFN';
  matchedExistingId?: string;
  skipReason?: string;
}

/**
 * Existing identity index for the merge preview. The EXID/UID/REFN columns
 * do not exist in the schema yet (built in the v418 apply phase), so the
 * durable match map is left empty and only the list of used IDs is
 * filled so an xref remap never collides with an existing member.
 */
async function loadExistingIdentityIndex(treeId: string): Promise<ExistingIdentityIndex> {
  const members = await prisma.familyMember.findMany({
    where: { treeId },
    select: { id: true },
  });
  return { byExid: {}, byUid: {}, byRefn: {}, usedIds: members.map((m) => m.id), startCounter: 1 };
}

app.post(
  '/api/v1/trees/:treeId/gedcom/preview',
  requireAuth,
  express.raw({ type: () => true, limit: '12mb' }),
  async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
    try {
      // Pure dry-run: check the guard first (404/403), then parse the file.
      const guard = await guardTreeAction(req.userId!, req.params.treeId, 'manage_membership');
      if (!guard.ok) {
        return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
      }

      // Must be multipart/form-data with file field `file`.
      const contentType = req.headers['content-type'];
      const isMultipart =
        typeof contentType === 'string' && contentType.toLowerCase().includes('multipart/form-data');
      if (!isMultipart || !Buffer.isBuffer(req.body)) {
        return res.status(400).json({ code: 'GEDCOM_BAD_REQUEST', message: 'Expected multipart/form-data with a file field named file' });
      }
      const upload = parseGedcomUpload(new Uint8Array(req.body), contentType);
      if (!upload.ok) {
        const message = upload.reason === 'NO_FILE'
          ? 'No GEDCOM file found in field file'
          : upload.reason === 'NO_FILENAME'
            ? 'Upload part must carry a filename'
            : 'File extension must be .ged or .gdz';
        const code = upload.reason === 'NO_FILE'
          ? 'GEDCOM_NO_FILE'
          : upload.reason === 'NO_FILENAME'
            ? 'GEDCOM_NO_FILENAME'
            : 'GEDCOM_BAD_EXTENSION';
        return res.status(400).json({ code, message });
      }

      // 10 MB limit from the actual byte size, not the file name (AC1).
      if (upload.bytes.length > GEDCOM_PREVIEW_MAX_BYTES) {
        return res.status(413).json({ code: 'GEDCOM_TOO_LARGE', message: 'File exceeds the 10 MB preview limit' });
      }

      // GEDCOM text extraction (gedzip or plain); an invalid ZIP archive
      // is thrown by importGedzip and mapped to a stable 400 code.
      let text: string;
      try {
        text = extractGedcom(upload.bytes).text;
      } catch {
        return res.status(400).json({ code: 'GEDCOM_INVALID_ARCHIVE', message: 'The uploaded archive is not a valid GEDZIP file' });
      }

      // A random file that is not a GEDCOM document is rejected with a stable
      // 400 code; vendor parsers often only warn instead of throwing.
      if (!looksLikeGedcom(text)) {
        return res.status(400).json({ code: 'GEDCOM_MALFORMED', message: 'The uploaded file is not a valid GEDCOM document' });
      }

      // STG v464 unit 1c: byte-level GEDCOM 7 charset gate before the
      // vendor parse. An optional U+FEFF BOM is stripped during the check;
      // a byte violation (C0 outside 09/0A/0D, DEL, C1, noncharacter,
      // non-ASCII) is rejected fail-closed 400 with the first violating
      // byte offset. If it passes: the pipeline below runs exactly as before.
      const charsetChecked = resolveAfterCharsetGate(text);
      if (!charsetChecked.ok) {
        const firstCharsetError = charsetChecked.errors[0];
        return res.status(400).json({
          code: 'GEDCOM_INVALID_CHARSET',
          message: firstCharsetError.message,
          offset: firstCharsetError.byteOffset,
        });
      }

      // Parse vendor g7 + the import-gate batch rejections per line (AC2).
      const parseWarnings: string[] = [];
      const individuals = importIndividuals(text, (msg) => parseWarnings.push(msg));
      const families = importFamilies(text, (msg) => parseWarnings.push(msg));
      const gateResult = runImportGate(gateEntriesFromGedcom(text));

      // Import plan, merge plan preview, and the living count.
      const plan = buildImportPlan(individuals, families);
      const mergePlan = buildMergePlan(
        incomingRecordsFromGedcom(text),
        await loadExistingIdentityIndex(req.params.treeId),
      );
      const livingAffected = plan.members.filter((m) => m.livingSuggested === true).length;

      const summary = buildPreviewSummary(mergePlan, gateResult.rejects.length, livingAffected);
      const planPreview: GedcomPreviewPlanItem[] = mergePlan.entries.slice(0, GEDCOM_PREVIEW_PLAN_LIMIT).map((e) => {
        const item: GedcomPreviewPlanItem = {
          source: e.source,
          incomingXref: e.incomingXref,
          newInternalId: e.newInternalId,
          status: e.status,
        };
        if (e.matchType !== undefined) item.matchType = e.matchType;
        if (e.matchedExistingId !== undefined) item.matchedExistingId = e.matchedExistingId;
        if (e.skipReason !== undefined) item.skipReason = e.skipReason;
        return item;
      });

      // Dry-run: summary response + plan preview, NO DB writes.
      res.json({
        ok: true,
        dryRun: true,
        uploadKind: detectUploadKind(upload.bytes),
        summary,
        plan: planPreview,
        planTruncated: mergePlan.entries.length > GEDCOM_PREVIEW_PLAN_LIMIT,
        planTotal: mergePlan.entries.length,
        gateRejects: gateResult.rejects.slice(0, 50),
        parseWarningCount: parseWarnings.length,
      });
    } catch {
      // 500 without a stack trace to the client (AC3): stable generic message.
      res.status(500).json({ code: 'GEDCOM_PREVIEW_ERROR', message: 'Failed to preview GEDCOM file' });
    }
  },
);

// POST /api/v1/trees/:treeId/gedcom/apply
//
// v418 apply phase (AC1): the entire import pipeline runs again exactly
// like the preview route (vendor g7 parse, import-gate, importPlan,
// importMergePlan), then the plan is applied to the database in ONE
// atomic transaction via createPrismaApplyAdapter (AC2): any error
// rolls back every write through prisma.$transaction.
//
// Guard pattern exactly the v417 preview: 401 requireAuth, 404 missing tree,
// 403 FORBIDDEN_TREE non-owner (manage_membership owner-only). Multipart
// upload field `file`, extension .ged/.gdz, 10 MB limit (413).
// A validation failure is a stable 400 code INVALID_GEDCOM; any other error is 500
// without a stack trace to the client.

/** GEDCOM apply upload size limit (same as preview). */
const GEDCOM_APPLY_MAX_BYTES = 10 * 1024 * 1024;

app.post(
  '/api/v1/trees/:treeId/gedcom/apply',
  requireAuth,
  express.raw({ type: () => true, limit: '12mb' }),
  async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
    try {
      // Guard first (404/403), then parse the file: the preview pattern.
      const guard = await guardTreeAction(req.userId!, req.params.treeId, 'manage_membership');
      if (!guard.ok) {
        return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
      }

      // Must be multipart/form-data with file field `file`.
      const contentType = req.headers['content-type'];
      const isMultipart =
        typeof contentType === 'string' && contentType.toLowerCase().includes('multipart/form-data');
      if (!isMultipart || !Buffer.isBuffer(req.body)) {
        return res.status(400).json({ code: 'INVALID_GEDCOM', message: 'Expected multipart/form-data with a file field named file' });
      }
      const upload = parseGedcomUpload(new Uint8Array(req.body), contentType);
      if (!upload.ok || upload.bytes.length === 0) {
        // Extension other than .ged/.gdz, no file, no filename, or an empty
        // buffer: validation fails with a stable 400 code.
        return res.status(400).json({ code: 'INVALID_GEDCOM', message: 'Upload must be a non-empty .ged or .gdz file in field file' });
      }

      // 10 MB limit from the actual byte size (413).
      if (upload.bytes.length > GEDCOM_APPLY_MAX_BYTES) {
        return res.status(413).json({ code: 'GEDCOM_TOO_LARGE', message: 'File exceeds the 10 MB apply limit' });
      }

      // GEDCOM text extraction (gedzip or plain); an invalid archive is a 400.
      let text: string;
      try {
        text = extractGedcom(upload.bytes).text;
      } catch {
        return res.status(400).json({ code: 'INVALID_GEDCOM', message: 'The uploaded archive is not a valid GEDZIP file' });
      }

      // A random file that is not a GEDCOM document is rejected with a stable 400 code.
      if (!looksLikeGedcom(text)) {
        return res.status(400).json({ code: 'INVALID_GEDCOM', message: 'The uploaded file is not a valid GEDCOM document' });
      }

      // STG v464 unit 1c: byte-level GEDCOM 7 charset gate, same order
      // and response style as the preview route. If it passes: the pipeline
      // below runs exactly as before.
      const charsetChecked = resolveAfterCharsetGate(text);
      if (!charsetChecked.ok) {
        const firstCharsetError = charsetChecked.errors[0];
        return res.status(400).json({
          code: 'GEDCOM_INVALID_CHARSET',
          message: firstCharsetError.message,
          offset: firstCharsetError.byteOffset,
        });
      }

      // Pipeline replay in exactly the preview route order.
      const parseWarnings: string[] = [];
      const individuals = importIndividuals(text, (msg) => parseWarnings.push(msg));
      const families = importFamilies(text, (msg) => parseWarnings.push(msg));
      const gateResult = runImportGate(gateEntriesFromGedcom(text));
      const plan = buildImportPlan(individuals, families);
      const mergePlan = buildMergePlan(
        incomingRecordsFromGedcom(text),
        await loadExistingIdentityIndex(req.params.treeId),
      );
      const livingAffected = plan.members.filter((m) => m.livingSuggested === true).length;
      const summary = buildPreviewSummary(mergePlan, gateResult.rejects.length, livingAffected);

      // AC3: database snapshot BEFORE the apply transaction, via better-sqlite3
      // directly (not prisma). A snapshot failure is a 500 without writing anything
      // (it throws to the outer catch before the transaction starts).
      const snapshotDir = 'data/gedcom-snapshots';
      fs.mkdirSync(snapshotDir, { recursive: true });
      const snapshotPath = buildSnapshotPath(snapshotDir, req.params.treeId, Date.now());
      const dbPath = parseDatabaseUrl(process.env['DATABASE_URL'] || 'file:./prisma/dev.db');
      const snapDb = new Database(dbPath, { readonly: true });
      try {
        await snapDb.backup(snapshotPath);
      } finally {
        snapDb.close();
      }

      // Atomic apply: one transaction for all members + relationships.
      const report = await prisma.$transaction(async (tx) => {
        const io = createPrismaApplyAdapter(tx, req.params.treeId);
        return applyImportPlan(plan, io);
      });

      // AC4: one undo registry file per tree; a new apply overwrites the old
      // registry and deletes its old snapshot so they do not pile up.
      const undoDir = 'data/gedcom-undo';
      fs.mkdirSync(undoDir, { recursive: true });
      const registryPath = `${undoDir}/${req.params.treeId}.json`;
      const oldRaw = fs.existsSync(registryPath)
        ? fs.readFileSync(registryPath, 'utf8')
        : null;
      const oldEntry = oldRaw !== null ? parseRegistryFile(oldRaw) : null;
      if (oldEntry !== null) {
        fs.rmSync(oldEntry.snapshotPath, { force: true });
      }
      const token = randomBytes(24).toString('hex');
      const entry = buildUndoPayload(token, snapshotPath, Date.now(), 24, summary);
      fs.writeFileSync(registryPath, JSON.stringify(entry));

      res.json({
        summary,
        applied: report,
        undo: { token, expiresAt: entry.expiresAt },
      });
    } catch {
      // 500 without a stack trace to the client: stable generic message.
      res.status(500).json({ code: 'GEDCOM_APPLY_ERROR', message: 'Failed to apply GEDCOM import' });
    }
  },
);

// POST /api/v1/trees/:treeId/gedcom/undo
//
// v418 (AC3, AC4): restore the database from a snapshot created by the apply route.
// A single registry per tree at data/gedcom-undo/<treeId>.json; undo is
// one-shot: a successful restore deletes the registry and the snapshot file.
// An expired snapshot (past the 24 hour TTL) is cleaned up too, then 410.
// This route writes NOTHING besides restoring the snapshot and cleaning up
// the registry/snapshot files.

app.post(
  '/api/v1/trees/:treeId/gedcom/undo',
  requireAuth,
  async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
    try {
      const guard = await guardTreeAction(req.userId!, req.params.treeId, 'manage_membership');
      if (!guard.ok) {
        return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
      }

      // Empty registry = no pending undo.
      const registryPath = `data/gedcom-undo/${req.params.treeId}.json`;
      if (!fs.existsSync(registryPath)) {
        return res.status(404).json({ code: 'NO_PENDING_UNDO', message: 'No pending undo for this tree' });
      }
      const raw = fs.readFileSync(registryPath, 'utf8');
      const parsed = parseRegistryFile(raw);
      if (parsed === null) {
        // Corrupt contents cannot be trusted: treated as no pending undo.
        return res.status(404).json({ code: 'NO_PENDING_UNDO', message: 'No pending undo for this tree' });
      }

      // TTL exceeded: clean up the registry + snapshot, then 410.
      if (isExpired(parsed, Date.now())) {
        fs.rmSync(registryPath, { force: true });
        fs.rmSync(parsed.snapshotPath, { force: true });
        return res.status(410).json({ code: 'UNDO_EXPIRED', message: 'Undo window has expired' });
      }

      // The token must match the one received at apply time.
      if (req.body?.token !== parsed.token) {
        return res.status(403).json({ code: 'UNDO_TOKEN_MISMATCH', message: 'Undo token does not match' });
      }

      // Restore: overwrite the database with the snapshot via better-sqlite3 backup.
      const dbPath = parseDatabaseUrl(process.env['DATABASE_URL'] || 'file:./prisma/dev.db');
      const src = new Database(parsed.snapshotPath, { readonly: true });
      try {
        await src.backup(dbPath);
      } finally {
        src.close();
      }

      // One-shot: registry + snapshot are deleted after a successful restore.
      fs.rmSync(registryPath, { force: true });
      fs.rmSync(parsed.snapshotPath, { force: true });

      res.json({ restored: true, summary: parsed.summary });
    } catch {
      // 500 without a stack trace: a restore failure does not change the registry,
      // so undo can still be retried.
      res.status(500).json({ code: 'UNDO_RESTORE_FAILED', message: 'Failed to restore snapshot' });
    }
  },
);

// ─── Citation upsert routes (v470, GAP#1 sourcing) ────────
//
// Three idempotent find-or-create PUT routes for the tail of the GEDCOM
// import pipeline (CitationApi contract in src/lib/adapters/types.ts, called by
// RestAdapter after applyImportPlan). All routes use the
// 'manage_membership' guard: a documented decision so the permission is
// identical to the /gedcom/apply route, because citation upsert is only the
// tail of that same import pipeline (ADR 0002 matrix).
//
// Field mapping decision (v470 contract + wake-372 addendum):
// 1. Source: find-or-create on (treeId, title); title is filled with the pointer
//    verbatim because it is the only NOT NULL column suitable as a
//    stable key from the GEDCOM parse.
// 2. Citation: find-or-create on (sourceId, qualifier, transcription)
//    with qualifier = spec.page and transcription = spec.note;
//    confidence follows GEDCOM 7 QUAY semantics (0..3, higher
//    is more reliable): quay '3' stores primary, otherwise the column
//    default secondary applies.
// 3. LifeEvent: find-or-create on (treeId, memberId, eventType,
//    partnerMemberId). eventType maps one-to-one to the values
//    ALREADY written by existing code (EVENT_TAG in
//    src/lib/gedcom/citationApply.ts: BIRT, DEAT, MARR, DIV become
//    BIRTH, DEATH, MARRIAGE, DIVORCE; the same values are used by the existing query
//    in server/index.ts). A value outside those four is rejected 400
//    invalid_body. citationId is set when provided, and the
//    LifeEventCitation join row is written idempotently with order = the number of
//    existing joins for that lifeEvent.
//
// BOLA: the resource (source, member, partner, citation) must belong to the
// treeId on the path. A violation is answered 404 NOT_FOUND, consistent with the
// guardTreeAction pattern, so the existence of a row owned by another tree is not
// leaked. The tree guard itself answers 404 NOT_FOUND (missing tree) or
// 403 FORBIDDEN_TREE (insufficient role).

const CITATION_UPSERT_EVENT_TYPES = ['BIRTH', 'DEATH', 'MARRIAGE', 'DIVORCE'] as const;
type CitationUpsertEventType = (typeof CITATION_UPSERT_EVENT_TYPES)[number];

function isCitationUpsertEventType(value: unknown): value is CitationUpsertEventType {
  return typeof value === 'string' && (CITATION_UPSERT_EVENT_TYPES as readonly string[]).includes(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function invalidBody(res: express.Response, message: string): express.Response {
  return res.status(400).json({ code: 'invalid_body', message });
}

app.put(
  '/api/v1/trees/:treeId/places/upsert',
  requireAuth,
  async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
    try {
      const guard = await guardTreeAction(req.userId!, req.params.treeId, 'manage_membership');
      if (!guard.ok) {
        return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const displayName = typeof b.displayName === 'string' ? b.displayName.trim() : '';
      if (displayName.length === 0) {
        return invalidBody(res, 'displayName is required');
      }
      if (b.lang !== undefined && !isNonEmptyString(b.lang)) {
        return invalidBody(res, 'lang must be a non-empty string');
      }
      if (b.latitude !== undefined && (typeof b.latitude !== 'number' || !Number.isFinite(b.latitude))) {
        return invalidBody(res, 'latitude must be a number');
      }
      if (b.longitude !== undefined && (typeof b.longitude !== 'number' || !Number.isFinite(b.longitude))) {
        return invalidBody(res, 'longitude must be a number');
      }
      if (b.notes !== undefined && typeof b.notes !== 'string') {
        return invalidBody(res, 'notes must be a string');
      }
      // Kunci dedupe sama dengan @@unique([treeId, normalizedName]); logika
      // normalisasi dipinjam dari modul pure placeBackfillPlan, tidak
      // diduplikasi di route.
      const normalizedName = normalizePlaceName(displayName);
      const existing = await prisma.place.findFirst({
        where: { treeId: req.params.treeId, normalizedName },
      });
      if (existing) {
        // Idempoten dan tidak merusak data pengguna: hanya kolom yang
        // masih null yang diisi payload berikutnya.
        const patch: Record<string, unknown> = {};
        if (typeof b.lang === 'string' && existing.lang == null) patch.lang = b.lang;
        if (typeof b.latitude === 'number' && existing.latitude == null) patch.latitude = b.latitude;
        if (typeof b.longitude === 'number' && existing.longitude == null) patch.longitude = b.longitude;
        if (typeof b.notes === 'string' && existing.notes == null) patch.notes = b.notes;
        if (Object.keys(patch).length > 0) {
          await prisma.place.update({ where: { id: existing.id }, data: patch });
        }
        return res.json({ id: existing.id });
      }
      const created = await prisma.place.create({
        data: {
          treeId: req.params.treeId,
          displayName,
          normalizedName,
          ...(typeof b.lang === 'string' ? { lang: b.lang } : {}),
          ...(typeof b.latitude === 'number' ? { latitude: b.latitude } : {}),
          ...(typeof b.longitude === 'number' ? { longitude: b.longitude } : {}),
          ...(typeof b.notes === 'string' ? { notes: b.notes } : {}),
        },
      });
      return res.json({ id: created.id });
    } catch {
      res.status(500).json({ code: 'PLACE_UPSERT_FAILED', message: 'Failed to upsert place' });
    }
  },
);

app.put(
  '/api/v1/trees/:treeId/sources/upsert',
  requireAuth,
  async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
    try {
      const guard = await guardTreeAction(req.userId!, req.params.treeId, 'manage_membership');
      if (!guard.ok) {
        return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
      }
      const pointer = req.body?.pointer;
      if (!isNonEmptyString(pointer)) {
        return invalidBody(res, 'pointer is required');
      }
      // v471 AC2: refn dan refnType opsional. Keduanya string non-kosong
      // bila dikirim; tipe lain ditolak 400 agar payload rusak tidak
      // tersimpan diam-diam ke kolom nullable.
      const rawRefn = req.body?.refn;
      if (rawRefn !== undefined && !isNonEmptyString(rawRefn)) {
        return invalidBody(res, 'refn must be a non-empty string');
      }
      const rawRefnType = req.body?.refnType;
      if (rawRefnType !== undefined && !isNonEmptyString(rawRefnType)) {
        return invalidBody(res, 'refnType must be a non-empty string');
      }
      const refn = typeof rawRefn === 'string' ? rawRefn : null;
      const refnType = typeof rawRefnType === 'string' ? rawRefnType : null;
      const existing = await prisma.source.findFirst({
        where: { treeId: req.params.treeId, title: pointer },
      });
      if (existing) {
        // Idempoten: hanya isi kolom yang masih null. Nilai yang sudah
        // tercatat tidak pernah ditimpa oleh payload berikutnya.
        const patch: { refn?: string; refnType?: string } = {};
        if (refn !== null && existing.refn == null) patch.refn = refn;
        if (refnType !== null && existing.refnType == null) patch.refnType = refnType;
        if (Object.keys(patch).length > 0) {
          await prisma.source.update({ where: { id: existing.id }, data: patch });
        }
        return res.json({ id: existing.id });
      }
      const created = await prisma.source.create({
        data: {
          treeId: req.params.treeId,
          title: pointer,
          ...(refn === null ? {} : { refn }),
          ...(refnType === null ? {} : { refnType }),
        },
      });
      return res.json({ id: created.id });
    } catch {
      res.status(500).json({ code: 'SOURCE_UPSERT_FAILED', message: 'Failed to upsert source' });
    }
  },
);

app.put(
  '/api/v1/trees/:treeId/citations/upsert',
  requireAuth,
  async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
    try {
      const guard = await guardTreeAction(req.userId!, req.params.treeId, 'manage_membership');
      if (!guard.ok) {
        return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (!isNonEmptyString(b.sourceId) || !isNonEmptyString(b.memberId) || !isCitationUpsertEventType(b.eventType)) {
        return invalidBody(res, 'sourceId, memberId, and eventType (BIRTH, DEATH, MARRIAGE, DIVORCE) are required');
      }
      if (b.page !== undefined && typeof b.page !== 'string') {
        return invalidBody(res, 'page must be a string');
      }
      if (b.note !== undefined && typeof b.note !== 'string') {
        return invalidBody(res, 'note must be a string');
      }
      // BOLA: the source must belong to this tree.
      const source = await prisma.source.findFirst({
        where: { id: b.sourceId, treeId: req.params.treeId },
      });
      if (!source) {
        return res.status(404).json({ code: 'NOT_FOUND', message: 'Source not found on this tree' });
      }
      // BOLA: the event owner member must belong to this tree.
      const member = await prisma.familyMember.findFirst({
        where: { id: b.memberId, treeId: req.params.treeId },
      });
      if (!member) {
        return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found on this tree' });
      }
      const qualifier = typeof b.page === 'string' ? b.page : null;
      const transcription = typeof b.note === 'string' ? b.note : null;
      const confidence = b.quay === '3' ? 'primary' : 'secondary';
      let citation = await prisma.citation.findFirst({
        where: { sourceId: b.sourceId, qualifier, transcription },
      });
      if (!citation) {
        citation = await prisma.citation.create({
          data: { sourceId: b.sourceId, qualifier, transcription, confidence },
        });
      }
      return res.json({ id: citation.id });
    } catch {
      res.status(500).json({ code: 'CITATION_UPSERT_FAILED', message: 'Failed to upsert citation' });
    }
  },
);

app.put(
  '/api/v1/trees/:treeId/life-events/upsert',
  requireAuth,
  async (req: AuthenticatedRequest<{ treeId: string }>, res) => {
    try {
      const guard = await guardTreeAction(req.userId!, req.params.treeId, 'manage_membership');
      if (!guard.ok) {
        return res.status(guard.statusCode).json({ code: guard.code, message: guard.message });
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (!isNonEmptyString(b.memberId) || !isCitationUpsertEventType(b.eventType)) {
        return invalidBody(res, 'memberId and eventType (BIRTH, DEATH, MARRIAGE, DIVORCE) are required');
      }
      if (b.partnerMemberId !== undefined && !isNonEmptyString(b.partnerMemberId)) {
        return invalidBody(res, 'partnerMemberId must be a non-empty string');
      }
      if (b.citationId !== undefined && !isNonEmptyString(b.citationId)) {
        return invalidBody(res, 'citationId must be a non-empty string');
      }
      // BOLA: the member and partner must belong to this tree.
      const member = await prisma.familyMember.findFirst({
        where: { id: b.memberId, treeId: req.params.treeId },
      });
      if (!member) {
        return res.status(404).json({ code: 'NOT_FOUND', message: 'Member not found on this tree' });
      }
      const partnerValue = typeof b.partnerMemberId === 'string' ? b.partnerMemberId : null;
      if (partnerValue !== null) {
        const partner = await prisma.familyMember.findFirst({
          where: { id: partnerValue, treeId: req.params.treeId },
        });
        if (!partner) {
          return res.status(404).json({ code: 'NOT_FOUND', message: 'Partner member not found on this tree' });
        }
      }
      // BOLA: the citation (through its source) must belong to this tree.
      const citationValue = typeof b.citationId === 'string' ? b.citationId : null;
      if (citationValue !== null) {
        const citation = await prisma.citation.findFirst({
          where: { id: citationValue, source: { treeId: req.params.treeId } },
        });
        if (!citation) {
          return res.status(404).json({ code: 'NOT_FOUND', message: 'Citation not found on this tree' });
        }
      }
      let lifeEvent = await prisma.lifeEvent.findFirst({
        where: {
          treeId: req.params.treeId,
          memberId: b.memberId,
          eventType: b.eventType,
          partnerMemberId: partnerValue,
        },
      });
      if (!lifeEvent) {
        lifeEvent = await prisma.lifeEvent.create({
          data: {
            treeId: req.params.treeId,
            memberId: b.memberId,
            eventType: b.eventType,
            partnerMemberId: partnerValue,
            ...(citationValue === null ? {} : { citationId: citationValue }),
          },
        });
      } else if (citationValue !== null && lifeEvent.citationId !== citationValue) {
        // Cross-citation reuse: the same event is reused, and the single
        // citationId column is updated to the latest citation.
        lifeEvent = await prisma.lifeEvent.update({
          where: { id: lifeEvent.id },
          data: { citationId: citationValue },
        });
      }
      if (citationValue !== null) {
        const join = await prisma.lifeEventCitation.findFirst({
          where: { lifeEventId: lifeEvent.id, citationId: citationValue },
        });
        if (!join) {
          const order = await prisma.lifeEventCitation.count({
            where: { lifeEventId: lifeEvent.id },
          });
          await prisma.lifeEventCitation.create({
            data: { lifeEventId: lifeEvent.id, citationId: citationValue, order },
          });
        }
      }
      return res.json({ id: lifeEvent.id });
    } catch {
      res.status(500).json({ code: 'LIFE_EVENT_UPSERT_FAILED', message: 'Failed to upsert life event' });
    }
  },
);

// ─── Start ───────────────────────────────────────────────

// P2-7: the hourly digest check exists only when a mailer is configured.
startDigestScheduler();

// v400: automatic ICS feed token rotation runs beside the digest scheduler,
// with no configuration prerequisite because the feed does not depend on SMTP.
startIcsTokenRotationScheduler();

// v406: scheduled SQLite backup, default 24 hours, with no boot pass.
startBackupScheduler();

app.listen(PORT, () => {
  console.log(`🚀 API server running at http://localhost:${PORT}/api/v1`);
  console.log(`   Auth: JWT (7d expiry), bcrypt (12 rounds)`);
  console.log(`   Demo login: demo@familytree.app / demo123`);
});
