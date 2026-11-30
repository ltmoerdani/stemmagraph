// ===== Data Adapter Interface =====
// Database-agnostic contract. Implement this interface for any backend.
// Current adapters: mock (in-memory), rest (generic API), supabase

import type { FeedItem } from '../feed';
import type { FamilyPrivacySettingsValue } from '../privacy/family-privacy-settings';

// ─── Auth Types ───────────────────────────────────────────

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  familyName?: string;
  avatar?: string;
  /** Account state from the server (ADR 0002). Absent on adapters without accounts. */
  status?: 'pending' | 'active' | 'disabled';
  /** Installation-level role from the server. Absent on adapters without accounts. */
  role?: 'owner' | 'member';
  createdAt: string;
}

export interface AuthSession {
  user: AuthUser;
  token?: string;
  expiresAt?: string;
}

export interface AuthCredentials {
  email: string;
  password: string;
}

export interface RegisterInput {
  email: string;
  password: string;
  name: string;
  familyName?: string;
  /** Invitation token from a /register?invite= link (P2-3, optional). */
  invitationToken?: string;
}

// ─── Family Tree Types ────────────────────────────────────

export interface FamilyTreeRecord {
  id: string;
  name: string;
  description?: string;
  memberCount: number;
  generationCount: number;
  lastUpdated: string;
  createdAt: string;
  thumbnail?: string;
  /** The caller's role on this tree (P2-5): null on adapters without one. */
  role?: TreeRoleValue | null;
}

export interface CreateTreeInput {
  name: string;
  description?: string;
}

// ─── Family Member Types ──────────────────────────────────

export interface FamilyMemberRecord {
  id: string;
  treeId: string;
  name: string;
  nickname?: string;
  marga?: string;
  birthDate: string;
  deathDate?: string;
  /** GEDCOM-aligned optional columns (v116-ii): JSON of GenealogicalDate. */
  birthDateGed?: string;
  deathDateGed?: string;
  birthPlace?: string;
  currentLocation?: string;
  profession?: string;
  education?: string;
  gender: 'male' | 'female' | 'other';
  /** GEDCOM 7 SEX payload verbatim (v262): M/F/X/U or a non-enum value from the source. */
  sexGed?: string;
  /** ASSO associations between individuals from a GEDCOM import (v405), verbatim; undefined when empty. */
  associations?: unknown[];
  photoUrl?: string;
  email?: string;
  phone?: string;
  isAlive: boolean;
  // Per-individual sharing consent (S-06 Wave 1). "shared" exports the
  // member in full even while living; "private" redacts them. Undefined
  // (or NULL at the database level) means not yet recorded and the
  // export privacy gate redacts living members by default.
  privacyStatus?: 'shared' | 'private';
  generation: number;
  maritalStatus: 'single' | 'married' | 'divorced' | 'widowed';
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateMemberInput {
  name: string;
  nickname?: string;
  marga?: string;
  gender: 'male' | 'female' | 'other';
  /** GEDCOM 7 SEX payload verbatim (v262), optional; the fallback still comes from gender. */
  sexGed?: string;
  birthDate: string;
  birthPlace?: string;
  isAlive?: boolean;
  deathDate?: string;
  generation?: number;
  maritalStatus?: 'single' | 'married' | 'divorced' | 'widowed';
  privacyStatus?: 'shared' | 'private';
  /** ASSO associations verbatim from a GEDCOM import (v405); undefined when empty. */
  associations?: unknown[];
}

export interface MemberRelationship {
  id: string;
  treeId: string;
  memberId: string;
  relatedId: string;
  type: 'spouse' | 'parent' | 'child' | 'sibling';
}

// ─── Data Adapter Interface ───────────────────────────────

export interface DataAdapter {
  /** Unique identifier for this adapter */
  readonly name: string;
  /** Semantic version of the adapter implementation */
  readonly version: string;
  /** One-line description */
  readonly description: string;

  // ── Auth ──
  login(credentials: AuthCredentials): Promise<AuthSession>;
  register(input: RegisterInput): Promise<AuthSession>;
  logout(): Promise<void>;
  getSession(): Promise<AuthSession | null>;
  refreshSession(): Promise<AuthSession | null>;

  // ── Family Trees ──
  listTrees(): Promise<FamilyTreeRecord[]>;
  getTree(id: string): Promise<FamilyTreeRecord | null>;
  createTree(input: CreateTreeInput): Promise<FamilyTreeRecord>;
  updateTree(id: string, data: Partial<FamilyTreeRecord>): Promise<FamilyTreeRecord>;
  deleteTree(id: string): Promise<void>;

  // ── Family Members ──
  listMembers(treeId: string): Promise<FamilyMemberRecord[]>;
  getMember(id: string): Promise<FamilyMemberRecord | null>;
  createMember(treeId: string, input: CreateMemberInput): Promise<FamilyMemberRecord>;
  updateMember(id: string, data: Partial<FamilyMemberRecord>): Promise<FamilyMemberRecord>;
  deleteMember(id: string): Promise<void>;

  // ── Relationships ──
  listRelationships(treeId: string): Promise<MemberRelationship[]>;
  createRelationship(treeId: string, memberId: string, relatedId: string, type: MemberRelationship['type']): Promise<MemberRelationship>;
  deleteRelationship(id: string): Promise<void>;
}

// ─── Account Administration (P2-1) ────────────────────────
// Server-backed adapters (rest) implement this surface; mock and supabase
// adapters do not, and `getAccountAdminApi` returns null for them so the UI
// can hide the admin panel and notification menu instead of crashing.

export type AdminAccountStatus = 'pending' | 'active' | 'disabled';
export type AdminAccountRole = 'owner' | 'member';
export type AccountStatusAction = 'activate' | 'disable' | 'enable';

export interface AdminAccount {
  id: string;
  email: string;
  name: string;
  familyName: string | null;
  avatar: string | null;
  role: AdminAccountRole;
  status: AdminAccountStatus;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  type: string;
  payload: Record<string, unknown> | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsPage {
  notifications: AppNotification[];
  unreadCount: number;
}

export interface AccountAdminApi {
  listNotifications(): Promise<NotificationsPage>;
  markNotificationRead(id: string): Promise<AppNotification>;
  markAllNotificationsRead(): Promise<number>;
  listAccounts(): Promise<AdminAccount[]>;
  setAccountStatus(id: string, action: AccountStatusAction): Promise<AdminAccount>;
}

// ─── Invitations and tree membership (P2-3) ───────────────
// Server-backed adapters (rest) implement this surface; mock and supabase
// adapters do not, and `getInvitationAdminApi` returns null for them so the
// UI can hide the invitations panel instead of crashing.

/** Public, PII-minimal context a registration link carries (GET /invitations/:token/info). */
export interface InvitationContextInfo {
  type: 'personal' | 'family';
  treeName: string;
  inviterName: string;
  expiresAt: string;
  remainingUses: number;
}

export type InvitationState = 'active' | 'expired' | 'exhausted' | 'revoked' | 'consumed';
export type InvitationTypeValue = 'personal' | 'family';
export type InvitationChannel = 'manual' | 'wa' | 'email';
export type TreeRoleValue = 'owner' | 'editor' | 'viewer';

/** Invitation as shown on every surface after creation: token masked. */
export interface InvitationRecord {
  id: string;
  treeId: string;
  type: InvitationTypeValue;
  grantedRole: TreeRoleValue;
  channel: string | null;
  state: InvitationState;
  failureCode: string | null;
  usedCount: number;
  maxUses: number;
  remainingUses: number;
  tokenMasked: string;
  expiresAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
}

/** Creation response: the only surface where the full token and URL appear. */
export interface CreatedInvitation extends InvitationRecord {
  token: string;
  url: string;
}

export interface CreateInvitationInput {
  type: InvitationTypeValue;
  grantedRole: TreeRoleValue;
  channel?: InvitationChannel;
  /** Family invitations only; the server clamps it to 1..100 (default 20). */
  maxUses?: number;
}

/** A user's membership row on one tree, with display columns for owners. */
export interface TreeMembershipRecord {
  id: string;
  treeId: string;
  userId: string;
  role: TreeRoleValue;
  email: string;
  name: string;
  userStatus: string;
  createdAt: string;
}

export interface InvitationAdminApi {
  /** Public fetch, no session needed; throws AdapterError on 404/410 dead links. */
  getInvitationInfo(token: string): Promise<InvitationContextInfo>;
  listInvitations(treeId: string): Promise<InvitationRecord[]>;
  createInvitation(treeId: string, input: CreateInvitationInput): Promise<CreatedInvitation>;
  revokeInvitation(invitationId: string): Promise<InvitationRecord>;
  listTreeMembership(treeId: string): Promise<TreeMembershipRecord[]>;
  updateTreeMembershipRole(treeId: string, membershipId: string, role: TreeRoleValue): Promise<TreeMembershipRecord>;
  removeTreeMembership(treeId: string, membershipId: string): Promise<void>;
}

// ─── Share link management (S-05, ADR 0010) ──────────────

/**
 * One row of the owner's share link list. The token only ever appears
 * masked (tokenMasked); the server never sends the full value.
 */
export interface ShareLinkRecord {
  id: string;
  treeId: string;
  mode: string;
  state: 'active' | 'revoked';
  tokenMasked: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

/**
 * Server-backed share link surface (owner only). Only the REST adapter
 * implements it; getShareLinkAdminApi returns null for the others so
 * the panel shows an honest unavailable state.
 */
export interface ShareLinkAdminApi {
  listShareLinks(treeId: string): Promise<ShareLinkRecord[]>;
  revokeShareLink(linkId: string): Promise<ShareLinkRecord>;
  /**
   * Creates one share link and answers the full token exactly once,
   * the invitation discipline (ADR 0004): later surfaces show only
   * the masked form, so the caller must capture it here.
   */
  createShareLink(
    treeId: string,
    body: { mode: 'public' | 'password'; password?: string },
  ): Promise<ShareLinkRecord & { token: string }>;
}

// ─── Family relationship privacy settings (v445 phase 2) ──

/**
 * Server-backed surface for the per-tree relationship privacy settings.
 * Only adapters that talk to the server implement it: the values live in
 * the FamilyPrivacySettings table behind the API. Mock and supabase
 * adapters get null from getPrivacySettingsApi so the panel renders an
 * honest unavailable state instead of a permanent fetch error.
 *
 * Values use the same pure type as server validation
 * (FamilyPrivacySettingsValue), so ranges and modes are not duplicated.
 */
export interface PrivacySettingsApi {
  /** GET /trees/:treeId/privacy-settings: effective settings for the tree. */
  getPrivacySettings(treeId: string): Promise<FamilyPrivacySettingsValue>;
  /** PUT /trees/:treeId/privacy-settings: upsert; 422 carries { errors: string[] }. */
  updatePrivacySettings(treeId: string, value: FamilyPrivacySettingsValue): Promise<FamilyPrivacySettingsValue>;
}

// ─── Activity feed (P2-6, ADR 0006) ──────────────────────

/** One page of the activity feed plus the cursor for the next page. */
export interface ActivityFeedPage {
  items: FeedItem[];
  nextCursor: string | null;
}

/** Query options; every field is optional and re-validated server side. */
export interface ActivityFeedQueryOptions {
  /** One of the event types in the vocabulary; absent means no filter. */
  type?: string;
  /** Server clamps into 1..100, default 50. */
  limit?: number;
  /** Opaque cursor from a previous response's nextCursor. */
  before?: string;
}

/**
 * Server-backed activity feed surface (read-only). Only the REST adapter
 * implements it: the feed reads the server event store, which mock and
 * supabase adapters do not have. getActivityFeedApi returns null for them
 * so the UI can show an honest unavailable state instead of crashing.
 */
export interface ActivityFeedApi {
  fetchActivityFeed(options?: ActivityFeedQueryOptions): Promise<ActivityFeedPage>;
}

// ─── Growth metrics (P2-8) ────────────────────────────────
// Server-backed owner dashboard surface (read-only). Only the REST adapter
// implements it: the metrics read the server event store, which mock and
// supabase adapters do not have. getGrowthMetricsApi returns null for them
// so the UI can show an honest unavailable state instead of fake numbers.

/** One projected ISO week; rates arrive rounded to 4 decimals by the server. */
export interface GrowthWeekMetrics {
  isoWeek: string;
  startAt: string;
  endAt: string;
  e1: number;
  e2: number;
  e3: number;
  k: number;
  pakaiRate: number;
  aktivasiRate: number;
  denominator: number;
}

/** Whole response of GET /admin/metrics/growth. */
export interface GrowthMetricsSnapshot {
  weeks: GrowthWeekMetrics[];
  treesWithActiveEditorPct: number;
}

export interface GrowthMetricsQueryOptions {
  /** Server clamps into 1..26, default 12. */
  weeks?: number;
}

export interface GrowthMetricsApi {
  fetchGrowthMetrics(options?: GrowthMetricsQueryOptions): Promise<GrowthMetricsSnapshot>;
}

// ─── Weekly digest (P2-7, ADR 0008) ───────────────────────
// Server-backed user settings surface. Only the REST adapter implements
// it: the digest reads the server event store, which mock and supabase
// adapters do not have. getDigestApi returns null for them so the UI can
// hide the digest panel instead of crashing or faking a toggle.

/** Preview of the digest the caller would receive for the last complete ISO week. */
export interface DigestPreview {
  window: { startAt: string; endAt: string };
  /** Current consent switch; the preview renders even when false. */
  optIn: boolean;
  /** True when nothing happened on the caller's trees last week. */
  empty: boolean;
  subject: string | null;
  body: string | null;
}

export interface DigestApi {
  /** GET /digest/weekly: look before you switch on. */
  fetchWeeklyDigestPreview(): Promise<DigestPreview>;
  /** PUT /digest/preferences: flips only the caller's own optIn column. */
  updateDigestPreferences(optIn: boolean): Promise<{ optIn: boolean }>;
}

// ─── Change review (P2-5, ADR 0009) ──────────────────────

export type ChangeTargetTypeValue = 'member' | 'relationship';
export type ChangeProposalState = 'pending' | 'rejected' | 'distinct';

/**
 * One proposal as the server formats it: before/after are the frozen
 * proposal-field slices (never ids-only and never the full record), and
 * an accepted proposal is consumed, so it stops appearing here.
 */
export interface ChangeProposalRecord {
  id: string;
  treeId: string;
  proposerUserId: string;
  targetType: ChangeTargetTypeValue;
  targetId: string;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  state: ChangeProposalState;
  reasonNote: string;
  autoAccepted: boolean;
  decidedByUserId: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateChangeProposalInput {
  targetType: ChangeTargetTypeValue;
  targetId: string;
  /** Proposal-field slice only; the server re-validates the contract. */
  afterJson: Record<string, unknown>;
  /** 3..500 chars, required so the owner never reviews a mute edit. */
  reasonNote: string;
}

/** The caller's role comes back with the list: owner sees all, editor own. */
export interface ChangeProposalPage {
  role: TreeRoleValue;
  proposals: ChangeProposalRecord[];
}

/**
 * Server-backed change-review surface. Only the REST adapter implements
 * it: the queue lives in the ChangeProposal table behind the API. The UI
 * hides every change-review surface for null (mock, supabase) instead of
 * crashing, and viewers are refused by the server with 403 anyway.
 */
export interface ChangeReviewApi {
  listChangeProposals(treeId: string): Promise<ChangeProposalPage>;
  createChangeProposal(treeId: string, input: CreateChangeProposalInput): Promise<ChangeProposalRecord>;
  acceptChangeProposal(proposalId: string): Promise<{ accepted: string }>;
  rejectChangeProposal(proposalId: string, decisionNote: string): Promise<ChangeProposalRecord>;
  distinctChangeProposal(proposalId: string, decisionNote?: string): Promise<ChangeProposalRecord>;
}

// ─── Member consent ledger (S-06c) ──────────────────────
// Read-write per-member surface. Only the REST adapter implements it: the
// append-only ledger lives in the ConsentRecord table behind the API. The
// UI renders the history read-only and offers Grant/Revoke actions; mock
// and supabase adapters get null from getConsentApi and hide the section.

/** One ledger row as the server returns it (chronological ascending). */
export interface ConsentRecordView {
  id: string;
  memberId: string;
  action: 'grant' | 'revoke' | 'regrant';
  scope: string;
  note: string | null;
  at: string;
}

/** Whole GET response: replayed rows plus the current granted flag. */
export interface ConsentStateView {
  records: ConsentRecordView[];
  granted: boolean;
}

/** Whole 201 response of a successful POST. */
export interface ConsentMutationResult {
  record: ConsentRecordView;
  granted: boolean;
  privacyStatus: 'shared' | 'private';
}

export interface ConsentApi {
  /** GET /members/:memberId/consent: replayed ledger, oldest first. */
  getConsent(memberId: string): Promise<ConsentStateView>;
  /** POST /members/:memberId/consent: append one grant/revoke/regrant row. */
  postConsent(memberId: string, action: ConsentRecordView['action'], scope: string, note?: string): Promise<ConsentMutationResult>;
}

/** One row of the self-service overview (v409 AC1): members matching the
 *  logged-in user email, with current consent state per member. */
export interface SelfConsentEntry {
  memberId: string;
  treeId: string;
  treeName: string;
  granted: boolean;
  lastAction: ConsentRecordView['action'] | null;
  lastAt: string | null;
}

/** Whole GET /consent/self/members response (v409 AC1). */
export interface SelfConsentOverview {
  members: SelfConsentEntry[];
}

/** Self-service consent surface (v409 AC3). Only the REST adapter
 *  implements it: the subject data routes go behind /api/v1 like the owner
 *  surface. Mock and supabase adapters get null from getConsentSelfApi and
 *  the panel hides. */
export interface ConsentSelfApi {
  /** GET /consent/self/members: list of self members plus consent state. */
  listSelfConsent(): Promise<SelfConsentOverview>;
  /** GET /members/:memberId/consent/self: replayed ledger, oldest first. */
  getSelfConsent(memberId: string): Promise<ConsentStateView>;
  /** GET /members/:memberId/consent/self/events (v411): full ledger rows, oldest first. */
  getSelfConsentEvents(memberId: string): Promise<{ records: ConsentRecordView[] }>;
  /** POST /members/:memberId/consent/self: append one grant/revoke/regrant row as the data subject. */
  postSelfConsent(memberId: string, action: ConsentRecordView['action'], scope: string, note?: string): Promise<ConsentMutationResult>;
}

/** Snapshot of the data erasure status (v420 AC1) for one self member.
 *  The adapter normalizes status: REQUESTED becomes pending, COMPLETED
 *  becomes completed, anything else (including 404) becomes none. */
export interface ErasureStatusView {
  status: 'pending' | 'completed' | 'none';
  requestedAt: string | null;
  completedAt: string | null;
}

/** Data erasure mutation result (v420 AC1): the latest status plus the HTTP
 *  code from the server so the UI can tell 201 created apart from 200 cancelled. */
export interface ErasureMutationResult {
  view: ErasureStatusView;
  statusCode: number;
}

/** Self-service data erasure surface (v420 AC1). Only the REST adapter
 *  implements it; mock and supabase adapters get null from getErasureApi
 *  so the section is hidden, the same pattern as getConsentSelfApi. */
export interface ErasureSelfApi {
  /** GET /members/:memberId/erasure: current erasure status. */
  getErasure(memberId: string): Promise<ErasureStatusView>;
  /** POST /members/:memberId/erasure: request permanent anonymization. */
  requestErasure(memberId: string): Promise<ErasureMutationResult>;
  /** DELETE /members/:memberId/erasure: cancel a pending request. */
  cancelErasure(memberId: string): Promise<ErasureMutationResult>;
}

// ─── Error Types ──────────────────────────────────────────

export class AdapterError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode?: number,
    /**
     * Per-field error list from a 422 response { errors: string[] }
     * (the privacy-settings route pattern, v445). Optional: most routes
     * only send code + message.
     */
    public readonly serverErrors?: string[],
  ) {
    super(message);
    this.name = 'AdapterError';
  }
}

export class AuthError extends AdapterError {
  constructor(message: string, code = 'AUTH_ERROR', statusCode?: number) {
    super(message, code, statusCode);
    this.name = 'AuthError';
  }
}

export class NotFoundError extends AdapterError {
  constructor(message: string, code = 'NOT_FOUND') {
    super(message, code, 404);
    this.name = 'NotFoundError';
  }
}

// ─── Citation surface (v155-iii-a) ────────────────────────
// Server-backed citation surface for the GEDCOM import pipeline. Only the
// REST adapter implements it; mock and supabase adapters get null from
// getCitationApi so the import UI skips citation wiring instead of
// crashing. Its contract follows CitationApplyIO in citationApply.ts.

/** Event type that owns the citation, aligned with the GEDCOM event vocabulary. */
export type CitationEventType = 'BIRTH' | 'DEATH' | 'MARRIAGE' | 'DIVORCE';

/** One citation spec sent to the server on upsert. */
export interface CitationSpec {
  sourceId: string;
  sourcePointer: string;
  page: string | undefined;
  quay: string | undefined;
  note: string | undefined;
  eventType: CitationEventType;
  memberId: string;
  partnerMemberId: string | undefined;
}

/**
 * Citation surface in the style of AccountAdminApi: the API stands alone and
 * adds nothing to DataAdapter. The implementation never throws on a network
 * failure; the caller receives a valid empty shape instead.
 */
export interface CitationApi {
  /** Upsert one source and return its id; the pointer is passed through verbatim. */
  upsertSource(treeId: string, pointer: string): Promise<string>;
  /** Upsert one place by display name and return its id; lang opsional. */
  upsertPlace(treeId: string, displayName: string, lang?: string): Promise<string>;
  /** Upsert one citation; returns the id, or void when the server skips it. */
  upsertCitation(treeId: string, spec: CitationSpec): Promise<string | void>;
  /** Upsert a minimal LifeEvent so the citation has an owning event. */
  upsertLifeEvent(
    treeId: string,
    memberId: string,
    eventType: CitationEventType,
    partnerMemberId?: string,
    citationId?: string,
  ): Promise<string>;
}

// ─── Upcoming anniversaries (v277 phase ii) ─────────────────────────
// Server-backed read-only surface for upcoming wedding anniversaries.
// Data lives behind GET /api/v1/trees/:treeId/stats/anniversaries/upcoming
// (server v275). Only the REST adapter implements it; mock and supabase
// adapters get null from getStatsApi so the sidebar skips the section
// instead of computing from client store. DTOs are defined locally;
// this file must not import types from src/lib/stats.

/** One wedding-anniversary row from the server, already computed and sorted. */
export interface UpcomingAnniversaryDto {
  /** Stable couple id: the two memberIds sorted lexically and joined by a colon. */
  pairId: string;
  /** Names of both partners, in the order the server orders the couple. */
  partnerNames: [string, string];
  /** Original marriage date, format YYYY-MM-DD. */
  marriageDate: string;
  /** Nearest upcoming anniversary, format YYYY-MM-DD. */
  nextAnniversary: string;
  /** Days until the next anniversary; 0 means today. */
  daysUntil: number;
  /** Number of married years being celebrated. */
  yearsMarried: number;
}

/**
 * Generation-count aggregate for one tree from the stats/generations
 * endpoint (server v284). Non-PII: the response carries a single number.
 */
export interface GenerationsCountDto {
  /** Number of generations in the tree; 0 when no family relationships exist yet. */
  generationCount: number;
}

/**
 * Family-size aggregate for one tree from the stats/family-size
 * endpoint (server v288). Non-PII: only aggregate numbers and distribution buckets.
 */
export interface FamilySizeStatsDto {
  average: number | null;
  median: number | null;
  max: number;
  distribution: {
    zero: number;
    oneToTwo: number;
    threeToFour: number;
    fivePlus: number;
  };
  familyCount: number;
  excludedCount: number;
}

/**
 * One row of the oldest-living-members ranking (v302). Non-PII: only id and
 * age in whole years; the server never sends name or birth date.
 */
export interface OldestLivingEntryDto {
  /** Member id, explicitly allowed for an authorized client-side join. */
  id: string;
  /** Age in whole years at query time (anniversary-aware). */
  ageYears: number;
}

/**
 * Server stats surface in the style of ActivityFeedApi: the API stands alone
 * and adds nothing to DataAdapter. The implementation lets network errors or
 * non-OK responses propagate to the caller without a catch.
 */
export interface StatsApi {
  /** Fetch upcoming wedding anniversaries; days is optional, server default 30. */
  listUpcomingAnniversaries(treeId: string, days?: number): Promise<UpcomingAnniversaryDto[]>;
  /** Fetch the tree's generation-count aggregate; read-only, a single non-PII number. */
  getGenerationsCount(treeId: string): Promise<GenerationsCountDto>;
  /** Fetch the tree's family-size aggregate; read-only, non-PII, average and median are null when there are no families. */
  getFamilySizeStats(treeId: string): Promise<FamilySizeStatsDto>;
  /** Fetch the tree's oldest-living ranking; read-only, non-PII: id and ageYears without a name. */
  getOldestLiving(treeId: string): Promise<OldestLivingEntryDto[]>;
  /** Fetch aggregate place-distribution map points (v399); read-only, pure non-PII lat/lng/count. */
  getPlaceDistribution(treeId: string): Promise<PlaceDistributionDto>;
  /** Fetch the country/region distribution aggregate (v413); read-only, non-PII, passes the server's k=3 suppression. */
  getFamilyDistribution(treeId: string): Promise<FamilyDistributionDto>;
}

/**
 * Aggregate place-distribution map point (v399). Non-PII: rounded to 2
 * decimals, no place name, no member identity.
 */
export interface PlaceDistributionPointDto {
  lat: number;
  lng: number;
  count: number;
}

/**
 * places/distribution route payload (v399): pure aggregate points plus
 * two non-identifying audit counts.
 */
export interface PlaceDistributionDto {
  points: PlaceDistributionPointDto[];
  totalPlaced: number;
  excludedNoCoords: number;
}

// ─── Family distribution (v413 phase 1) ───────────────────
// Member distribution aggregate per country and admin region from the
// stats/distribution endpoint (server v413). Non-PII: only country and
// region names after two-level generalization plus counts that pass the
// server's k-anonymity suppression k = 3; no coordinates, no precise
// place names, no member identity.

/** One admin region row under a country; count already passes the k threshold. */
export interface FamilyDistributionRegionDto {
  /** Region name from the token before the country, lowercase. */
  region: string;
  /** Number of members in this region after suppression. */
  count: number;
}

/** One country row with its regions that pass the k threshold. */
export interface FamilyDistributionCountryDto {
  /** Country name from the last token after the comma, lowercase. */
  country: string;
  /** Number of members in this country after suppression. */
  count: number;
  /** Regions in this country whose count meets the k threshold. */
  regions: FamilyDistributionRegionDto[];
}

/**
 * stats/distribution route payload (v413): a country-then-region hierarchy
 * plus two aggregate audit counts that may be shown without suppression.
 */
export interface FamilyDistributionDto {
  countries: FamilyDistributionCountryDto[];
  totalWithPlace: number;
  excludedNoPlace: number;
}

/** Duplicate candidates among existing members for one prospective new member (v388). */
export interface DuplicateCandidateDto {
  memberId: string;
  score: number;
  reasons: string[];
}

/**
 * Duplicate check surface used when entering a member (v388): the API stands
 * alone like StatsApi and is read-only. Adapters without a server (mock,
 * supabase) get null from getDuplicateCheckApi and the UI skips the check.
 */
export interface DuplicateCheckApi {
  /** Compare one prospective member with the tree's existing members; name is required, birthDate and marga are optional. */
  checkDuplicateCandidates(
    treeId: string,
    params: { name: string; birthDate?: string; marga?: string },
  ): Promise<{ candidates: DuplicateCandidateDto[] }>;
}

/**
 * Guided member merge surface (v390 phase 1): one POST per execution with
 * primary-name confirmation. Adapters without a server (mock, supabase)
 * get null from getMergeApi and the UI hides the merge action.
 */
export interface MergeApi {
  /** Merge duplicate members (duplicateId) into the primary; confirmName must match the primary name. */
  mergeMember(
    treeId: string,
    duplicateId: string,
    params: { targetId: string; confirmName: string },
  ): Promise<MergeMemberResult>;
  /** Reverse a merge from the journal (v391); 422 when not merged, no journal, or state mismatch. */
  unmergeMember(treeId: string, duplicateId: string): Promise<{ unmerged: boolean; duplicateId: string }>;
  /** List the tree's merge approvals (v392 AC6); status is optional to filter to PENDING. */
  listMergeApprovals(treeId: string, params?: { status?: string }): Promise<MergeApprovalRecord[]>;
  /** Decide an approval: approve executes the merge, reject executes nothing. */
  decideMergeApproval(
    treeId: string,
    approvalId: string,
    action: 'approve' | 'reject',
  ): Promise<MergeApprovalDecision>;
}

/** Merge result (v392): 200 merged immediately, or 202 approval queued with reasons. */
export type MergeMemberResult =
  | { merged: true; primaryId: string }
  | { merged: false; needsApproval: true; approvalId: string; reasons: MergeRiskReasonView[] };

/** One risky-merge reason (v392), shown in the dialog and approval panel. */
export interface MergeRiskReasonView {
  code: 'RELATION_REWIRE' | 'RELATION_DELETE' | 'FACTS_MOVED' | 'GENERATION_BOTH_CONNECTED';
  actual: number;
  threshold: number;
}

/** Merge approval row (v392 AC6) from GET merge-approvals. */
export interface MergeApprovalRecord {
  id: string;
  treeId: string;
  primaryId: string;
  duplicateId: string;
  reasons: MergeRiskReasonView[];
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXECUTED' | 'EXPIRED';
  requesterId: string;
  deciderId: string | null;
  createdAt: string;
  decidedAt: string | null;
  expiresAt: string;
}

/** Approval decision result (approve = EXECUTED, reject = REJECTED). */
export interface MergeApprovalDecision {
  approvalId: string;
  status: 'EXECUTED' | 'REJECTED';
  deciderId: string;
  decidedAt: string;
  primaryId?: string;
}

/** Family calendar ICS feed token surface (v394 AC5). */
export interface CalendarFeedApi {
  /** Create a new token (the old one dies); the full token exists only in this response. */
  rotateCalendarToken(treeId: string): Promise<{ token: string }>;
  /** Revoke the feed token (set null); the feed answers 404 after revoke. */
  revokeCalendarToken(treeId: string): Promise<{ revoked: boolean }>;
}

/** Member photo upload result (v398). */
export interface MemberPhotoUploadResult {
  ok: boolean;
  photoUrl: string;
  member: FamilyMemberRecord;
}

/** Member photo surface (v398): upload and delete a profile photo. */
export interface MemberPhotoApi {
  /**
   * Upload a member photo. bytes MUST be the result of a canvas re-encode
   * (AC2: EXIF metadata including GPS is stripped client-side before sending).
   */
  uploadMemberPhoto(memberId: string, bytes: Uint8Array, mime: 'image/jpeg' | 'image/png' | 'image/webp'): Promise<MemberPhotoUploadResult>;
  /** Delete a member photo (physical file removed + photoUrl column cleared). */
  deleteMemberPhoto(memberId: string): Promise<{ ok: boolean; member: FamilyMemberRecord }>;
  /**
   * Load authorized photo bytes for rendering via an object URL (an img
   * element cannot carry an Authorization header, so authorized serving
   * happens through fetch + blob).
   */
  fetchMemberPhoto(memberId: string): Promise<Uint8Array>;
}

// --- Member comments (v416) -------------------------------
// Read-write comment surface on one member. Only the REST adapter
// implements it: comments live in the Comment table behind the API. Mock
// and supabase adapters get null from getCommentApi and the comment
// section hides instead of crashing.

/** One comment row as the server returns it. */
export interface CommentItem {
  id: string;
  memberId: string;
  userId: string;
  userName?: string;
  body: string;
  createdAt: string;
}

/** Paginated comment surface for one member, cursor style. */
export interface CommentApi {
  /** GET /members/:memberId/comments: one page plus nextCursor. */
  listComments(memberId: string, after?: string): Promise<{ comments: CommentItem[]; nextCursor: string | null }>;
  /** POST /members/:memberId/comments: append one comment. */
  postComment(memberId: string, body: string): Promise<{ comment: CommentItem }>;
  /** DELETE /comments/:commentId: remove one comment. */
  deleteComment(commentId: string): Promise<void>;
}
// --- GEDCOM import surface (v461) --------------------------
// Client wiring for the server routes /trees/:treeId/gedcom/preview,
// /apply, and /undo (v417-v418). Only the REST adapter talks to the
// server; mock and supabase get null from getGedcomImportApi and the
// UI hides the server import flow, the getMergeApi pattern.

/** Dry-run summary the server computes from the import pipeline. */
export interface GedcomPreviewSummary {
  total: number;
  new: number;
  matchCandidate: number;
  skipped: number;
  /** Number of rows rejected by the import gate. */
  gateRejectCount: number;
  /** Planned import members suggested as living. */
  livingAffected: number;
}

/** One merge-plan entry in the preview response (max 200 entries). */
export interface GedcomPreviewPlanItem {
  source: 'INDI' | 'FAM';
  incomingXref?: string;
  newInternalId?: string;
  status: 'NEW' | 'MATCH_CANDIDATE' | 'SKIPPED';
  matchType?: 'EXID' | 'UID' | 'REFN';
  matchedExistingId?: string;
  skipReason?: string;
}

/** One import-gate-rejected row that the server passes through. */
export interface GedcomGateRejectView {
  line: number;
  structureUri: string;
  reason: 'unknown_structure' | 'cardinality_violated';
}

/** POST /trees/:treeId/gedcom/preview response (pure dry-run). */
export interface GedcomPreviewResult {
  ok: boolean;
  dryRun: boolean;
  uploadKind: 'gedcom' | 'gedzip';
  summary: GedcomPreviewSummary;
  plan: GedcomPreviewPlanItem[];
  planTruncated: boolean;
  planTotal: number;
  gateRejects: GedcomGateRejectView[];
  parseWarningCount: number;
}

/** Atomic apply report from the server (mirrors ImportApplyReport). */
export interface GedcomApplyReport {
  createdMembers: { xref?: string; id: string }[];
  duplicateXrefs: (string | undefined)[];
  failedMembers: { xref?: string; error: string }[];
  createdRelations: number;
  skippedRelations: { memberXref: string; relatedXref: string; reason: string }[];
  failedRelations: { memberXref: string; relatedXref: string; error: string }[];
  /** Per-member warnings ('duplicate-xref', 'no-xref'); not failures. */
  memberWarnings: { xref?: string; warning: string }[];
}

/** POST /trees/:treeId/gedcom/apply response. */
export interface GedcomApplyResult {
  summary: GedcomPreviewSummary;
  applied: GedcomApplyReport;
  /** Single-use undo token, 24h TTL on the server. */
  undo: { token: string; expiresAt: string };
}

/** POST /trees/:treeId/gedcom/undo response (single use). */
export interface GedcomUndoResult {
  restored: boolean;
  summary: GedcomPreviewSummary;
}

/**
 * Server-side GEDCOM import surface (v461): dry-run preview, atomic apply
 * with an undo token, and single-use undo. Adapters without a server (mock,
 * supabase) get null from getGedcomImportApi and the UI hides the server
 * import flow, the getMergeApi pattern.
 */
export interface GedcomImportApi {
  /** Dry-run without writing to the DB; .ged/.gdz file bytes max 10 MB. */
  gedcomPreview(treeId: string, bytes: Uint8Array, fileName: string): Promise<GedcomPreviewResult>;
  /** Atomic apply; the response carries a 24h-TTL undo token. */
  gedcomApply(treeId: string, bytes: Uint8Array, fileName: string): Promise<GedcomApplyResult>;
  /** Single-use undo from the latest apply snapshot. */
  gedcomUndo(treeId: string, token: string): Promise<GedcomUndoResult>;
}
