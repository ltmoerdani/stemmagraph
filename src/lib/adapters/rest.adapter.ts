// ===== REST API Adapter =====
// Generic REST adapter for any backend (MySQL, PostgreSQL, SQLite, etc.)
// that exposes a standard REST API.
//
// Expected API endpoints (configurable via constructor):
//   POST   /auth/login
//   POST   /auth/register
//   POST   /auth/logout
//   GET    /auth/session
//   GET    /trees
//   GET    /trees/:id
//   POST   /trees
//   PUT    /trees/:id
//   DELETE /trees/:id
//   GET    /trees/:id/members
//   GET    /members/:id
//   POST   /trees/:id/members
//   PUT    /members/:id
//   DELETE /members/:id
//   GET    /trees/:id/relationships
//   POST   /trees/:id/relationships
//   DELETE /relationships/:id
//   GET    /trees/:id/privacy-settings
//   PUT    /trees/:id/privacy-settings

import {
  DataAdapter,
  AuthSession,
  AuthCredentials,
  RegisterInput,
  FamilyTreeRecord,
  CreateTreeInput,
  FamilyMemberRecord,
  CreateMemberInput,
  MemberRelationship,
  AccountAdminApi,
  AdminAccount,
  AccountStatusAction,
  AppNotification,
  NotificationsPage,
  InvitationAdminApi,
  ShareLinkRecord,
  InvitationContextInfo,
  InvitationRecord,
  CreatedInvitation,
  CreateInvitationInput,
  TreeMembershipRecord,
  TreeRoleValue,
  ActivityFeedApi,
  ActivityFeedPage,
  ActivityFeedQueryOptions,
  GrowthMetricsApi,
  GrowthMetricsSnapshot,
  GrowthMetricsQueryOptions,
  DigestApi,
  DigestPreview,
  ChangeReviewApi,
  ChangeProposalPage,
  ChangeProposalRecord,
  CreateChangeProposalInput,
  ConsentApi,
  ConsentSelfApi,
  ConsentRecordView,
  ConsentStateView,
  ConsentMutationResult,
  SelfConsentOverview,
  ErasureSelfApi,
  ErasureStatusView,
  ErasureMutationResult,
  CitationApi,
  CitationSpec,
  CitationEventType,
  StatsApi,
  UpcomingAnniversaryDto,
  GenerationsCountDto,
  FamilySizeStatsDto,
  OldestLivingEntryDto,
  PlaceDistributionDto,
  FamilyDistributionDto,
  MergeApi,
  MergeMemberResult,
  MergeApprovalRecord,
  MergeApprovalDecision,
  MergeRiskReasonView,
  CalendarFeedApi,
  AdapterError,
  AuthError,
  MemberPhotoApi,
  MemberPhotoUploadResult,
  CommentApi,
  CommentItem,
  GedcomImportApi,
  GedcomPreviewResult,
  GedcomApplyResult,
  GedcomUndoResult,
} from './types';
import type { DuplicateCandidateDto, DuplicateCheckApi, PrivacySettingsApi } from './types';
import type { FeedItem } from '../feed';
import type { FamilyPrivacySettingsValue } from '../privacy/family-privacy-settings';

/**
 * P2-1 (ADR 0002): server error codes that describe an unusable account
 * state rather than bad credentials. Login surfaces them as AuthError.
 */
const ACCOUNT_STATE_ERROR_CODES = new Set(['ACCOUNT_PENDING', 'ACCOUNT_DISABLED']);

/**
 * localStorage key dedicated to the REST session token. Separate from the
 * zustand `auth-storage`: isAuthenticated is persisted there, and a token
 * that vanishes on reload makes the shell look logged in while every API
 * call returns 401. This dedicated key also makes logout cleanup easier.
 */
const AUTH_TOKEN_STORAGE_KEY = 'stemmagraph.auth-token';

interface RestAdapterOptions {
  baseUrl: string;
  headers?: Record<string, string>;
  /** Called on 401: return a new token (or null to force re-login) */
  onTokenRefresh?: () => Promise<string | null>;
}

export class RestAdapter implements DataAdapter, AccountAdminApi, InvitationAdminApi, ActivityFeedApi, GrowthMetricsApi, DigestApi, ChangeReviewApi, ConsentApi, ConsentSelfApi, ErasureSelfApi, CitationApi, StatsApi, DuplicateCheckApi, MergeApi, CalendarFeedApi, MemberPhotoApi, CommentApi, GedcomImportApi, PrivacySettingsApi {
  readonly name = 'rest';
  readonly version = '1.0.0';
  readonly description = 'Generic REST API adapter (MySQL / PostgreSQL / etc.)';

  private token: string | null = null;
  /** Recursion guard: a request inside onTokenRefresh does not trigger another refresh. */
  private refreshing = false;
  private options: RestAdapterOptions;

  constructor(options: RestAdapterOptions) {
    this.options = {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    };
    // Restore the persisted token so a reload does not lose the session.
    this.token = this.readStoredToken();
  }

  /** The token currently in use (restored from localStorage in the constructor). */
  getAuthToken(): string | null {
    return this.token;
  }

  // ── Token persistence ───────────────────────────────────
  // localStorage may not exist (node tests, SSR): every access is
  // defensive and falls back silently to memory only.

  private readStoredToken(): string | null {
    try {
      if (typeof localStorage === 'undefined') return null;
      return localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  /** Set/clear the token in memory and localStorage; null clears both. */
  private setToken(token: string | null): void {
    this.token = token;
    try {
      if (typeof localStorage === 'undefined') return;
      if (token === null) localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
      else localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } catch {
      // Private mode / full quota: the token still lives in memory.
    }
  }

  // ── HTTP Helpers ────────────────────────────────────────

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const url = `${this.options.baseUrl}${path}`;
    const headers: Record<string, string> = { ...this.options.headers };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const res = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    // Auto-refresh the token on 401, once. The `refreshing` guard suppresses
    // recursion when onTokenRefresh itself validates via getSession().
    if (res.status === 401) {
      const newToken = this.refreshing ? null : await this.runTokenRefresh();
      if (newToken) {
        this.setToken(newToken);
        headers['Authorization'] = `Bearer ${newToken}`;
        const retry = await fetch(url, {
          method,
          headers,
          body: body ? JSON.stringify(body) : undefined,
        });
        // A retry that is still 401 means the session is truly dead: drop the
        // token so the next reload does not show a fake logged-in shell.
        if (retry.status === 401) this.setToken(null);
        if (!retry.ok) {
          const err = await retry.json().catch(() => ({}));
          throw new AdapterError(
            err.message || retry.statusText,
            err.code || 'API_ERROR',
            retry.status,
            Array.isArray(err.errors) ? err.errors : undefined,
          );
        }
        if (retry.status === 204) return undefined as T;
        return retry.json();
      }
      // No refresher or the refresh failed: the old token is unusable.
      this.setToken(null);
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new AdapterError(
        err.message || res.statusText,
        err.code || 'API_ERROR',
        res.status,
        Array.isArray(err.errors) ? err.errors : undefined,
      );
    }

    // Handle 204 No Content
    if (res.status === 204) return undefined as T;
    return res.json();
  }

  /**
   * Run onTokenRefresh once, without throwing: a refresh failure is treated
   * as "no new token" by request().
   */
  private async runTokenRefresh(): Promise<string | null> {
    if (!this.options.onTokenRefresh) return null;
    this.refreshing = true;
    try {
      return await this.options.onTokenRefresh();
    } catch {
      return null;
    } finally {
      this.refreshing = false;
    }
  }

  // ── Auth ────────────────────────────────────────────────

  async login(credentials: AuthCredentials): Promise<AuthSession> {
    try {
      const session = await this.request<AuthSession>('POST', '/auth/login', credentials);
      this.setToken(session.token ?? null);
      return session;
    } catch (e) {
      // P2-1: a pending or disabled account is a typed auth state, not a
      // generic API failure. request() only knows AdapterError, so rethrow
      // the state codes as AuthError for the login screen to branch on.
      if (e instanceof AdapterError && ACCOUNT_STATE_ERROR_CODES.has(e.code)) {
        throw new AuthError(e.message, e.code, e.statusCode);
      }
      throw e;
    }
  }

  async register(input: RegisterInput): Promise<AuthSession> {
    const body = await this.request<AuthSession & { message?: string }>('POST', '/auth/register', input);
    // P2-1: a later registration is born pending and gets no token. The
    // server answers 202 with the user and an honest message; surface that
    // as a typed error so the auth store can show the waiting screen
    // instead of pretending the user signed in.
    if (!body.token && body.user?.status === 'pending') {
      throw new AuthError(
        body.message ?? 'Account created, waiting for activation',
        'ACCOUNT_PENDING',
        202,
      );
    }
    this.setToken(body.token ?? null);
    return body;
  }

  async logout(): Promise<void> {
    try {
      await this.request<void>('POST', '/auth/logout');
    } finally {
      // Local logout always succeeds: the token must not linger in
      // localStorage even when the server answers with an error.
      this.setToken(null);
    }
  }

  async getSession(): Promise<AuthSession | null> {
    try {
      return await this.request<AuthSession>('GET', '/auth/session');
    } catch (e) {
      // 401/403/404 = the session is definitely invalid; null is the honest answer.
      // Transport errors (fetch reject, 5xx, dropped network) still propagate
      // so authStore can tell "dead session" apart from "server unreachable"
      // and does not wipe the cached identity because of a glitch.
      if (e instanceof AdapterError && (e.statusCode === 401 || e.statusCode === 403 || e.statusCode === 404)) {
        return null;
      }
      throw e;
    }
  }

  async refreshSession(): Promise<AuthSession | null> {
    if (this.options.onTokenRefresh) {
      const newToken = await this.runTokenRefresh();
      if (newToken) {
        this.setToken(newToken);
        return this.getSession();
      }
    }
    return null;
  }

  // ── Family Trees ────────────────────────────────────────

  async listTrees(): Promise<FamilyTreeRecord[]> {
    return this.request<FamilyTreeRecord[]>('GET', '/trees');
  }

  async getTree(id: string): Promise<FamilyTreeRecord | null> {
    try {
      return await this.request<FamilyTreeRecord>('GET', `/trees/${id}`);
    } catch (e) {
      if (e instanceof AdapterError && e.statusCode === 404) return null;
      throw e;
    }
  }

  async createTree(input: CreateTreeInput): Promise<FamilyTreeRecord> {
    return this.request<FamilyTreeRecord>('POST', '/trees', input);
  }

  async updateTree(id: string, data: Partial<FamilyTreeRecord>): Promise<FamilyTreeRecord> {
    return this.request<FamilyTreeRecord>('PUT', `/trees/${id}`, data);
  }

  async deleteTree(id: string): Promise<void> {
    await this.request<void>('DELETE', `/trees/${id}`);
  }

  // ── Family Members ──────────────────────────────────────

  async listMembers(treeId: string): Promise<FamilyMemberRecord[]> {
    return this.request<FamilyMemberRecord[]>('GET', `/trees/${treeId}/members`);
  }

  async getMember(id: string): Promise<FamilyMemberRecord | null> {
    try {
      return await this.request<FamilyMemberRecord>('GET', `/members/${id}`);
    } catch (e) {
      if (e instanceof AdapterError && e.statusCode === 404) return null;
      throw e;
    }
  }

  async createMember(treeId: string, input: CreateMemberInput): Promise<FamilyMemberRecord> {
    return this.request<FamilyMemberRecord>('POST', `/trees/${treeId}/members`, input);
  }

  async updateMember(id: string, data: Partial<FamilyMemberRecord>): Promise<FamilyMemberRecord> {
    return this.request<FamilyMemberRecord>('PUT', `/members/${id}`, data);
  }

  async deleteMember(id: string): Promise<void> {
    await this.request<void>('DELETE', `/members/${id}`);
  }

  // ── Relationships ───────────────────────────────────────

  async listRelationships(treeId: string): Promise<MemberRelationship[]> {
    return this.request<MemberRelationship[]>('GET', `/trees/${treeId}/relationships`);
  }

  async createRelationship(
    treeId: string,
    memberId: string,
    relatedId: string,
    type: MemberRelationship['type'],
  ): Promise<MemberRelationship> {
    return this.request<MemberRelationship>('POST', `/trees/${treeId}/relationships`, {
      memberId,
      relatedId,
      type,
    });
  }

  async deleteRelationship(id: string): Promise<void> {
    await this.request<void>('DELETE', `/relationships/${id}`);
  }

  // ── Account Administration (P2-1) ───────────────────────
  // Mirrors server/index.ts: notifications belong to the caller; account
  // management is owner-gated server side. The adapter only routes calls.

  async listNotifications(): Promise<NotificationsPage> {
    const body = await this.request<{ notifications: AppNotification[]; unreadCount: number }>(
      'GET',
      '/notifications',
    );
    return {
      notifications: body.notifications ?? [],
      unreadCount: body.unreadCount ?? 0,
    };
  }

  async markNotificationRead(id: string): Promise<AppNotification> {
    const body = await this.request<{ notification: AppNotification }>(
      'POST',
      `/notifications/${id}/read`,
    );
    return body.notification;
  }

  async markAllNotificationsRead(): Promise<number> {
    const body = await this.request<{ updated: number }>('POST', '/notifications/read-all');
    return body.updated ?? 0;
  }

  async listAccounts(): Promise<AdminAccount[]> {
    const body = await this.request<{ accounts: AdminAccount[] }>('GET', '/admin/accounts');
    return body.accounts ?? [];
  }

  async setAccountStatus(id: string, action: AccountStatusAction): Promise<AdminAccount> {
    const body = await this.request<{ account: AdminAccount }>(
      'POST',
      `/admin/accounts/${id}/${action}`,
    );
    return body.account;
  }

  // ── Invitations and tree membership (P2-3) ──────────────
  // Pure routing: every authorization decision lives in the server
  // (FORBIDDEN_TREE, TREE_LAST_OWNER_GUARD, INVITATION_* codes).

  async getInvitationInfo(token: string): Promise<InvitationContextInfo> {
    // Public endpoint; works with or without a session token.
    return this.request<InvitationContextInfo>('GET', `/invitations/${token}/info`);
  }

  async listInvitations(treeId: string): Promise<InvitationRecord[]> {
    const body = await this.request<{ invitations: InvitationRecord[] }>(
      'GET',
      `/trees/${treeId}/invitations`,
    );
    return body.invitations ?? [];
  }

  async createInvitation(treeId: string, input: CreateInvitationInput): Promise<CreatedInvitation> {
    const body = await this.request<{ invitation: CreatedInvitation }>(
      'POST',
      `/trees/${treeId}/invitations`,
      input,
    );
    return body.invitation;
  }

  async revokeInvitation(invitationId: string): Promise<InvitationRecord> {
    const body = await this.request<{ invitation: InvitationRecord }>(
      'POST',
      `/invitations/${invitationId}/revoke`,
    );
    return body.invitation;
  }

  // ── Share link management (S-05) ─────────────────────────
  // Pure routing: the server decides owner-only access and answers
  // FORBIDDEN_TREE / SHARE_LINK_* codes; the panel renders them verbatim.

  async listShareLinks(treeId: string): Promise<ShareLinkRecord[]> {
    const body = await this.request<{ shareLinks: ShareLinkRecord[] }>(
      'GET',
      `/trees/${treeId}/share-links`,
    );
    return body.shareLinks ?? [];
  }

  async revokeShareLink(linkId: string): Promise<ShareLinkRecord> {
    const body = await this.request<{ shareLink: ShareLinkRecord }>(
      'POST',
      `/share-links/${linkId}/revoke`,
    );
    return body.shareLink;
  }

  async createShareLink(
    treeId: string,
    body: { mode: 'public' | 'password'; password?: string },
  ): Promise<ShareLinkRecord & { token: string }> {
    const created = await this.request<ShareLinkRecord & { token: string }>(
      'POST',
      `/trees/${treeId}/share-links`,
      body,
    );
    return created;
  }

  async listTreeMembership(treeId: string): Promise<TreeMembershipRecord[]> {
    const body = await this.request<{ members: TreeMembershipRecord[] }>(
      'GET',
      `/trees/${treeId}/membership`,
    );
    return body.members ?? [];
  }

  async updateTreeMembershipRole(
    treeId: string,
    membershipId: string,
    role: TreeRoleValue,
  ): Promise<TreeMembershipRecord> {
    const body = await this.request<{ membership: TreeMembershipRecord }>(
      'PUT',
      `/trees/${treeId}/membership/${membershipId}`,
      { role },
    );
    return body.membership;
  }

  async removeTreeMembership(treeId: string, membershipId: string): Promise<void> {
    await this.request<void>('DELETE', `/trees/${treeId}/membership/${membershipId}`);
  }

  // ── Family relationship privacy settings (v445 phase 2) ──
  // Pure routing: GET may be read by every tree member, PUT is guarded by the
  // server for owner/editor. Range and mode validation stays in the server's
  // pure module; 422 { code, errors: string[] } surfaces as an AdapterError
  // with `serverErrors` so the panel can map per field.

  async getPrivacySettings(treeId: string): Promise<FamilyPrivacySettingsValue> {
    return this.request<FamilyPrivacySettingsValue>(
      'GET',
      `/trees/${encodeURIComponent(treeId)}/privacy-settings`,
    );
  }

  async updatePrivacySettings(
    treeId: string,
    value: FamilyPrivacySettingsValue,
  ): Promise<FamilyPrivacySettingsValue> {
    return this.request<FamilyPrivacySettingsValue>(
      'PUT',
      `/trees/${encodeURIComponent(treeId)}/privacy-settings`,
      value,
    );
  }

  // ── Activity feed (P2-6, ADR 0006) ─────────────────────
  // Read-only projection of the server event store. The server validates
  // ?type= against the event vocabulary, clamps ?limit= into 1..100
  // and treats ?before= as an opaque keyset cursor, so this method only
  // forwards what the caller picked in the UI.

  async fetchActivityFeed(options: ActivityFeedQueryOptions = {}): Promise<ActivityFeedPage> {
    const params = new URLSearchParams();
    if (options.type !== undefined && options.type !== '') params.set('type', options.type);
    if (options.limit !== undefined) params.set('limit', String(options.limit));
    if (options.before !== undefined && options.before !== '') params.set('before', options.before);
    const query = params.toString();
    const body = await this.request<{ items: FeedItem[]; nextCursor: string | null }>(
      'GET',
      `/activity-feed${query === '' ? '' : `?${query}`}`,
    );
    return { items: body.items ?? [], nextCursor: body.nextCursor ?? null };
  }

  // ── Growth metrics (P2-8, ADR 0007) ────────────────────
  // Read-only owner dashboard. The server parses ?weeks= (integer, clamped
  // into 1..26, default 12), projects stored events server-side, and rounds
  // rates to 4 decimals, so the adapter only forwards the requested span.

  async fetchGrowthMetrics(options: GrowthMetricsQueryOptions = {}): Promise<GrowthMetricsSnapshot> {
    const params = new URLSearchParams();
    if (options.weeks !== undefined) params.set('weeks', String(options.weeks));
    const query = params.toString();
    return this.request<GrowthMetricsSnapshot>(
      'GET',
      `/admin/metrics/growth${query === '' ? '' : `?${query}`}`,
    );
  }

  // ── Upcoming anniversaries (v277 phase ii) ──────────────
  // Read-only routing to the server v275 endpoint. The server computes
  // everything (window days default 30, range 1..365) and returns ready
  // entries, so the adapter only forwards the optional query.
  // Network errors and non-OK responses propagate via this.request
  // without a local catch.

  async listUpcomingAnniversaries(treeId: string, days?: number): Promise<UpcomingAnniversaryDto[]> {
    const query = days === undefined ? '' : `?days=${encodeURIComponent(String(days))}`;
    return this.request<UpcomingAnniversaryDto[]>(
      'GET',
      `/trees/${encodeURIComponent(treeId)}/stats/anniversaries/upcoming${query}`,
    );
  }

  // ── Generations count (v285 phase iii) ──────────────────
  // Read-only routing to the server v284 aggregate endpoint. The server
  // computes the generation depth, so the adapter only carries the tree
  // id. Network errors and non-OK responses propagate via this.request
  // without a local catch.

  async getGenerationsCount(treeId: string): Promise<GenerationsCountDto> {
    return this.request<GenerationsCountDto>(
      'GET',
      `/trees/${encodeURIComponent(treeId)}/stats/generations`,
    );
  }

  // ── Family size stats (v289 phase iii) ──────────────────
  // Read-only routing to the server v288 aggregate endpoint. The server
  // computes the family size distribution, so the adapter only carries
  // the tree id. Network errors and non-OK responses propagate via
  // this.request without a local catch.

  async getFamilySizeStats(treeId: string): Promise<FamilySizeStatsDto> {
    return this.request<FamilySizeStatsDto>(
      'GET',
      `/trees/${encodeURIComponent(treeId)}/stats/family-size`,
    );
  }

  // Read-only routing to the server v302 aggregate endpoint. The server
  // computes the oldest-living ranking, so the adapter only carries the tree
  // id. Network errors and non-OK responses propagate via this.request
  // without a local catch, exactly the getFamilySizeStats pattern.

  async getOldestLiving(treeId: string): Promise<OldestLivingEntryDto[]> {
    return this.request<OldestLivingEntryDto[]>(
      'GET',
      `/trees/${encodeURIComponent(treeId)}/stats/oldest-living`,
    );
  }

  // Read-only routing to the place-distribution map endpoint (v399). The
  // server aggregates pure 2-decimal cells {lat,lng,count}, so the adapter
  // only carries the tree id. Network errors and non-OK responses propagate
  // via this.request without a local catch, exactly the getOldestLiving pattern.
  async getPlaceDistribution(treeId: string): Promise<PlaceDistributionDto> {
    return this.request<PlaceDistributionDto>(
      'GET',
      `/trees/${encodeURIComponent(treeId)}/places/distribution`,
    );
  }

  // Read-only routing to the country/region distribution aggregate endpoint
  // (v413). The server computes the two-level generalization and k-anonymity
  // suppression k = 3, so the adapter only carries the tree id. Network
  // errors and non-OK responses propagate via this.request without a local
  // catch, exactly the getPlaceDistribution pattern.
  async getFamilyDistribution(treeId: string): Promise<FamilyDistributionDto> {
    return this.request<FamilyDistributionDto>(
      'GET',
      `/trees/${encodeURIComponent(treeId)}/stats/distribution`,
    );
  }

  // ── Weekly digest (P2-7, ADR 0008) ─────────────────────
  // Pure routing: the server renders the preview from stored events and
  // guards the preferences column per caller. The adapter sends one
  // boolean and gets one boolean back.

  async fetchWeeklyDigestPreview(): Promise<DigestPreview> {
    return this.request<DigestPreview>('GET', '/digest/weekly');
  }

  async updateDigestPreferences(optIn: boolean): Promise<{ optIn: boolean }> {
    return this.request<{ optIn: boolean }>('PUT', '/digest/preferences', { optIn });
  }

  // ── Change review (P2-5, ADR 0009) ─────────────────────
  // Pure routing again: roles, the distinct fence and the accept
  // transaction all live in the server. The adapter carries the field
  // slice in and the formatted proposal out.

  async listChangeProposals(treeId: string): Promise<ChangeProposalPage> {
    return this.request<ChangeProposalPage>('GET', `/trees/${treeId}/change-proposals`);
  }

  async createChangeProposal(
    treeId: string,
    input: CreateChangeProposalInput,
  ): Promise<ChangeProposalRecord> {
    const body = await this.request<{ proposal: ChangeProposalRecord }>(
      'POST',
      `/trees/${treeId}/change-proposals`,
      input,
    );
    return body.proposal;
  }

  async acceptChangeProposal(proposalId: string): Promise<{ accepted: string }> {
    return this.request<{ accepted: string }>('POST', `/change-proposals/${proposalId}/accept`);
  }

  async rejectChangeProposal(proposalId: string, decisionNote: string): Promise<ChangeProposalRecord> {
    const body = await this.request<{ proposal: ChangeProposalRecord }>(
      'POST',
      `/change-proposals/${proposalId}/reject`,
      { decisionNote },
    );
    return body.proposal;
  }

  async distinctChangeProposal(proposalId: string, decisionNote?: string): Promise<ChangeProposalRecord> {
    const body = await this.request<{ proposal: ChangeProposalRecord }>(
      'POST',
      `/change-proposals/${proposalId}/distinct`,
      decisionNote === undefined || decisionNote === '' ? {} : { decisionNote },
    );
    return body.proposal;
  }

  // ── Duplicate check on member entry (v388) ─────────────
  // Non-blocking warning surface: one GET per submission attempt.
  async checkDuplicateCandidates(
    treeId: string,
    params: { name: string; birthDate?: string; marga?: string },
  ): Promise<{ candidates: DuplicateCandidateDto[] }> {
    const query = new URLSearchParams();
    query.set('name', params.name);
    if (params.birthDate) query.set('birthDate', params.birthDate);
    if (params.marga) query.set('marga', params.marga);
    return this.request<{ candidates: DuplicateCandidateDto[] }>(
      'GET',
      `/trees/${encodeURIComponent(treeId)}/members/duplicates?${query.toString()}`
    );
  }

  // ── Guided member merge (v390 phase 1) ──────────────────
  // One POST per execution; server holds the transaction. Errors come
  // back as 4xx { code, message } and are surfaced to the dialog inline.
  // v392: the server answers 202 NEEDS_APPROVAL when the merge is risky;
  // request() passes 2xx through, so the union result branches here and
  // the dialog shows the queued-for-approval state instead of silence.
  async mergeMember(
    treeId: string,
    duplicateId: string,
    params: { targetId: string; confirmName: string },
  ): Promise<MergeMemberResult> {
    const body = await this.request<{ merged: boolean; primaryId: string; approvalId?: string; status?: string; reasons?: MergeRiskReasonView[] }>(
      'POST',
      `/trees/${encodeURIComponent(treeId)}/members/${encodeURIComponent(duplicateId)}/merge`,
      { targetId: params.targetId, confirmName: params.confirmName },
    );
    if (body.merged) {
      return { merged: true, primaryId: body.primaryId };
    }
    return {
      merged: false,
      needsApproval: true,
      approvalId: body.approvalId ?? '',
      reasons: Array.isArray(body.reasons) ? body.reasons : [],
    };
  }

  // ── Un-merge from journal (v391 phase 1) ────────────────
  // One POST per execution; server reverses exactly from the merge
  // journal inside one transaction. 422 { code, message } when the
  // member is not merged, the merge predates the journal, or current
  // data no longer matches the journal.
  async unmergeMember(
    treeId: string,
    duplicateId: string,
  ): Promise<{ unmerged: boolean; duplicateId: string }> {
    return this.request<{ unmerged: boolean; duplicateId: string }>(
      'POST',
      `/trees/${encodeURIComponent(treeId)}/members/${encodeURIComponent(duplicateId)}/unmerge`,
    );
  }

  // ── Merge approvals (v392 AC6) ─────────────────────────
  // Queue listing for the Dashboard panel plus the approve/reject
  // decision calls; guard lives server-side (owner/editor other than
  // the requester), the panel only renders outcomes honestly.
  async listMergeApprovals(treeId: string, params?: { status?: string }): Promise<MergeApprovalRecord[]> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    const qs = query.toString();
    const body = await this.request<{ approvals: MergeApprovalRecord[] }>(
      'GET',
      `/trees/${encodeURIComponent(treeId)}/merge-approvals${qs ? `?${qs}` : ''}`,
    );
    return Array.isArray(body.approvals) ? body.approvals : [];
  }

  async decideMergeApproval(
    treeId: string,
    approvalId: string,
    action: 'approve' | 'reject',
  ): Promise<MergeApprovalDecision> {
    return this.request<MergeApprovalDecision>(
      'POST',
      `/trees/${encodeURIComponent(treeId)}/merge-approvals/${encodeURIComponent(approvalId)}/${action}`,
    );
  }

  // ── Calendar feed token (v394 AC4/AC5) ─────────────────
  // Guard lives server-side (owner/editor); rotate returns the full token
  // exactly once, revoke sets the column null so the feed answers 404.
  async rotateCalendarToken(treeId: string): Promise<{ token: string }> {
    return this.request<{ token: string }>(
      'POST',
      `/trees/${encodeURIComponent(treeId)}/calendar-token/rotate`,
    );
  }

  async revokeCalendarToken(treeId: string): Promise<{ revoked: boolean }> {
    return this.request<{ revoked: boolean }>(
      'DELETE',
      `/trees/${encodeURIComponent(treeId)}/calendar-token`,
    );
  }

  // -- Member photo (v398 phase 1) --------------------------
  // Multipart FormData upload (avoids the global express.json limit), delete
  // via DELETE, and load authorized bytes for an object URL (an img element
  // cannot carry an Authorization header). EXIF stripping happens on the
  // client before the bytes reach here (AC2, canvas toBlob).
  async uploadMemberPhoto(
    memberId: string,
    bytes: Uint8Array,
    mime: 'image/jpeg' | 'image/png' | 'image/webp',
  ): Promise<MemberPhotoUploadResult> {
    const form = new FormData();
    form.append('photo', new Blob([bytes as BlobPart], { type: mime }), 'photo');
    const url = `${this.options.baseUrl}/members/${encodeURIComponent(memberId)}/photo`;
    const headers: Record<string, string> = {};
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
    let res = await fetch(url, { method: 'POST', headers, body: form });
    if (res.status === 401) {
      const newToken = this.refreshing ? null : await this.runTokenRefresh();
      if (newToken) {
        this.setToken(newToken);
        headers['Authorization'] = `Bearer ${newToken}`;
        res = await fetch(url, { method: 'POST', headers, body: form });
      }
      if (res.status === 401) this.setToken(null);
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new AdapterError(err.message || res.statusText, err.code || 'API_ERROR', res.status);
    }
    return res.json();
  }

  async deleteMemberPhoto(memberId: string): Promise<{ ok: boolean; member: FamilyMemberRecord }> {
    return this.request<{ ok: boolean; member: FamilyMemberRecord }>(
      'DELETE',
      `/members/${encodeURIComponent(memberId)}/photo`,
    );
  }

  async fetchMemberPhoto(memberId: string): Promise<Uint8Array> {
    const url = `${this.options.baseUrl}/members/${encodeURIComponent(memberId)}/photo`;
    const headers: Record<string, string> = {};
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
    let res = await fetch(url, { method: 'GET', headers });
    if (res.status === 401) {
      const newToken = this.refreshing ? null : await this.runTokenRefresh();
      if (newToken) {
        this.setToken(newToken);
        headers['Authorization'] = `Bearer ${newToken}`;
        res = await fetch(url, { method: 'GET', headers });
      }
      if (res.status === 401) this.setToken(null);
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new AdapterError(err.message || res.statusText, err.code || 'API_ERROR', res.status);
    }
    return new Uint8Array(await res.arrayBuffer());
  }

  // ── Member consent ledger (S-06c) ───────────────────────
  // Pure routing: the server replays the append-only ledger through the
  // pure reducer and guards tree access; invalid transitions come back as
  // 409 CONSENT_* codes that the modal renders inline.

  async getConsent(memberId: string): Promise<ConsentStateView> {
    const body = await this.request<ConsentStateView>('GET', `/members/${memberId}/consent`);
    return { records: body.records ?? [], granted: body.granted ?? false };
  }

  async postConsent(
    memberId: string,
    action: ConsentMutationResult['record']['action'],
    scope: string,
    note?: string,
  ): Promise<ConsentMutationResult> {
    const body = await this.request<ConsentMutationResult>('POST', `/members/${memberId}/consent`, {
      action,
      scope,
      ...(note === undefined ? {} : { note }),
    });
    return body;
  }

  // ── Consent self-service (v409) ────────────────────────
  // Subject data surface: pure routing to the /consent/self routes (v408-v409).
  // The response shape is fenced to a minimally valid shape, same as the owner path.

  async listSelfConsent(): Promise<SelfConsentOverview> {
    const body = await this.request<SelfConsentOverview>('GET', '/consent/self/members');
    return { members: Array.isArray(body.members) ? body.members : [] };
  }

  async getSelfConsent(memberId: string): Promise<ConsentStateView> {
    const body = await this.request<ConsentStateView>('GET', `/members/${memberId}/consent/self`);
    return { records: body.records ?? [], granted: body.granted ?? false };
  }

  async getSelfConsentEvents(memberId: string): Promise<{ records: ConsentRecordView[] }> {
    const body = await this.request<{ records?: ConsentRecordView[] }>('GET', `/members/${memberId}/consent/self/events`);
    return { records: Array.isArray(body.records) ? body.records : [] };
  }

  async postSelfConsent(
    memberId: string,
    action: ConsentMutationResult['record']['action'],
    scope: string,
    note?: string,
  ): Promise<ConsentMutationResult> {
    const body = await this.request<ConsentMutationResult>('POST', `/members/${memberId}/consent/self`, {
      action,
      scope,
      ...(note === undefined ? {} : { note }),
    });
    return body;
  }

  // ── Erasure self-service (v420) ────────────────────────
  // Pure routing to the /members/:id/erasure routes (S-09b-vi-ii). The server
  // response shape is fenced to a minimally valid shape: the status field
  // carries an HTTP code and the request field carries the ledger replay
  // state. Server status is normalized into a three-value view; 404 means no
  // request yet (none), not an error for the UI caller.

  async getErasure(memberId: string): Promise<ErasureStatusView> {
    try {
      const body = await this.request<{
        status?: number;
        request?: { status?: string; requestedAt?: string; completedAt?: string };
      }>('GET', `/members/${encodeURIComponent(memberId)}/erasure`);
      return RestAdapter.toErasureView(body.request);
    } catch (e) {
      if (e instanceof AdapterError && e.statusCode === 404) {
        return { status: 'none', requestedAt: null, completedAt: null };
      }
      throw e;
    }
  }

  async requestErasure(memberId: string): Promise<ErasureMutationResult> {
    const body = await this.request<{
      status?: number;
      request?: { status?: string; requestedAt?: string; completedAt?: string };
    }>('POST', `/members/${encodeURIComponent(memberId)}/erasure`);
    return { view: RestAdapter.toErasureView(body.request), statusCode: body.status ?? 200 };
  }

  async cancelErasure(memberId: string): Promise<ErasureMutationResult> {
    const body = await this.request<{
      status?: number;
      request?: { status?: string; requestedAt?: string; completedAt?: string };
    }>('DELETE', `/members/${encodeURIComponent(memberId)}/erasure`);
    return { view: RestAdapter.toErasureView(body.request), statusCode: body.status ?? 200 };
  }

  /** Normalize the server replay state into a three-value view (v420 AC1). */
  private static toErasureView(request?: {
    status?: string;
    requestedAt?: string;
    completedAt?: string;
  }): ErasureStatusView {
    const raw = request?.status;
    const status = raw === 'REQUESTED' ? 'pending' : raw === 'COMPLETED' ? 'completed' : 'none';
    return {
      status,
      requestedAt: request?.requestedAt ?? null,
      completedAt: request?.completedAt ?? null,
    };
  }

  // ── Citation surface (v155-iii-a) ───────────────────────
  // Pure routing to the /api/v1 routes behind CitationApplyIO: the pointer
  // and spec are passed through verbatim, the return shape is fenced to a
  // minimally valid shape, and network failures never propagate to the caller.

  async upsertSource(treeId: string, pointer: string): Promise<string> {
    try {
      const body = await this.request<{ id: string }>('PUT', `/trees/${treeId}/sources/upsert`, { pointer });
      return typeof body?.id === 'string' ? body.id : '';
    } catch {
      return '';
    }
  }

  async upsertPlace(treeId: string, displayName: string, lang?: string): Promise<string> {
    try {
      const body = await this.request<{ id: string }>('PUT', `/trees/${treeId}/places/upsert`, {
        displayName,
        ...(lang === undefined ? {} : { lang }),
      });
      return typeof body?.id === 'string' ? body.id : '';
    } catch {
      return '';
    }
  }

  async upsertCitation(treeId: string, spec: CitationSpec): Promise<string | void> {
    try {
      const body = await this.request<{ id?: string }>('PUT', `/trees/${treeId}/citations/upsert`, spec);
      return typeof body?.id === 'string' ? body.id : undefined;
    } catch {
      return undefined;
    }
  }

  async upsertLifeEvent(
    treeId: string,
    memberId: string,
    eventType: CitationEventType,
    partnerMemberId?: string,
    citationId?: string,
  ): Promise<string> {
    try {
      const body = await this.request<{ id: string }>('PUT', `/trees/${treeId}/life-events/upsert`, {
        memberId,
        eventType,
        ...(partnerMemberId === undefined ? {} : { partnerMemberId }),
        ...(citationId === undefined ? {} : { citationId }),
      });
      return typeof body?.id === 'string' ? body.id : '';
    } catch {
      return '';
    }
  }

  // -- Member comments (v416) -------------------------------
  // Pure routing to the /api/v1 routes (already included in baseUrl):
  // cursor-style list, post one comment, delete via 204.

  async listComments(memberId: string, after?: string): Promise<{ comments: CommentItem[]; nextCursor: string | null }> {
    const query = after === undefined ? '' : `?after=${encodeURIComponent(after)}`;
    const body = await this.request<{ comments?: CommentItem[]; nextCursor?: string | null }>(
      'GET',
      `/members/${memberId}/comments${query}`,
    );
    return { comments: Array.isArray(body.comments) ? body.comments : [], nextCursor: body.nextCursor ?? null };
  }

  async postComment(memberId: string, body: string): Promise<{ comment: CommentItem }> {
    return this.request<{ comment: CommentItem }>('POST', `/members/${memberId}/comments`, { body });
  }

  async deleteComment(commentId: string): Promise<void> {
    await this.request<void>('DELETE', `/comments/${commentId}`);
  }

  // -- GEDCOM import server (v461) --------------------------
  // Pure routing to the /trees/:treeId/gedcom/{preview,apply,undo} routes.
  // Multipart FormData upload on field `file` (the uploadMemberPhoto pattern):
  // Content-Type is not set manually so the FormData boundary is attached.
  // Stable error codes from the body are passed through verbatim to
  // AdapterError together with the HTTP status (INVALID_GEDCOM,
  // GEDCOM_TOO_LARGE, GEDCOM_INVALID_ARCHIVE, GEDCOM_MALFORMED, UNDO_EXPIRED,
  // NO_PENDING_UNDO, UNDO_TOKEN_MISMATCH).

  /** FormData shape for one GEDCOM file (.ged/.gdz) on field `file`. */
  private gedcomForm(bytes: Uint8Array, fileName: string): FormData {
    const form = new FormData();
    form.append('file', new Blob([bytes as BlobPart]), fileName);
    return form;
  }

  /** Single-attempt multipart POST plus 401 retry, the uploadMemberPhoto pattern. */
  private async sendGedcomMultipart<T>(path: string, form: FormData): Promise<T> {
    const url = `${this.options.baseUrl}${path}`;
    const headers: Record<string, string> = {};
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
    let res = await fetch(url, { method: 'POST', headers, body: form });
    if (res.status === 401) {
      const newToken = this.refreshing ? null : await this.runTokenRefresh();
      if (newToken) {
        this.setToken(newToken);
        headers['Authorization'] = `Bearer ${newToken}`;
        res = await fetch(url, { method: 'POST', headers, body: form });
      }
      if (res.status === 401) this.setToken(null);
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new AdapterError(err.message || res.statusText, err.code || 'API_ERROR', res.status);
    }
    return res.json();
  }

  async gedcomPreview(treeId: string, bytes: Uint8Array, fileName: string): Promise<GedcomPreviewResult> {
    return this.sendGedcomMultipart<GedcomPreviewResult>(
      `/trees/${encodeURIComponent(treeId)}/gedcom/preview`,
      this.gedcomForm(bytes, fileName),
    );
  }

  async gedcomApply(treeId: string, bytes: Uint8Array, fileName: string): Promise<GedcomApplyResult> {
    return this.sendGedcomMultipart<GedcomApplyResult>(
      `/trees/${encodeURIComponent(treeId)}/gedcom/apply`,
      this.gedcomForm(bytes, fileName),
    );
  }

  async gedcomUndo(treeId: string, token: string): Promise<GedcomUndoResult> {
    return this.request<GedcomUndoResult>(
      'POST',
      `/trees/${encodeURIComponent(treeId)}/gedcom/undo`,
      { token },
    );
  }
}
