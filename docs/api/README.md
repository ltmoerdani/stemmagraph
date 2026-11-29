# Stemmagraph HTTP API Reference

> **Status**: 🟢 Active
> **Topic**: HTTP API surface of `server/index.ts` (Express 5) plus the consent route adapters
> **Updated**: 2026-11-29
> **Tags**: api, rest, express, consent, gedcom, privacy, share-links

This document is derived only from the code as of branch `fix/v471-p0-p2-hardening`. Every row was read from a handler; nothing is inferred from naming or from older contract files. Where the code is genuinely ambiguous, the item is listed under [Known gaps](#26-known-gaps) instead of being guessed.

The API is a single Express application mounted at `/api/v1`. Routes are registered in four places:

| Registration site | File | Style |
|---|---|---|
| 97 top-level `app.get/post/put/delete` calls | `server/index.ts` | one statement per path |
| 1 indented `app.post` inside `for (const action of ['approve','reject'])` | `server/index.ts:2497` | one statement, two paths |
| 3 erasure routes via `createErasureExpressAdapter` | `src/server/consent/erasure-express-adapter.ts` | `registerErasureRoutes` |
| 3 withdrawal routes via `createWithdrawalExpressAdapter` | `src/server/consent/withdrawal-express-adapter.ts` | `registerWithdrawalRoutes` |

---

## 1. Conventions

### 1.1 Base path, transport, auth

- Base path: `/api/v1`. The client `RestAdapter` (`src/lib/adapters/rest.adapter.ts`) receives it as `baseUrl` and appends relative paths such as `/trees`.
- Auth: `Authorization: Bearer <jwt>`. Tokens carry `sub` (user id) and `jti`, expire in 7 days.
- `POST /auth/logout` records the `jti` in an in-memory revocation map until the token's own `exp`; `requireAuth` rejects revoked `jti`. A process restart clears the map (documented in the code as cache loss, not state loss).
- Bodies are JSON (`express.json()` is global). Two surfaces opt into raw bodies with `express.raw({ limit: '12mb' })` and parse multipart themselves: `POST /members/:id/photo` and the three GEDCOM routes.

### 1.2 Error envelope

Every JSON error is `{ "code": "<UPPER_SNAKE>", "message": "<human text>" }`; the HTTP status carries the class of failure. Two divergences exist and are repeated in Known gaps:

- The erasure and withdrawal routers emit lowercase codes (`not_found`, `forbidden`, `invalid_body`, `internal`) alongside `CONSENT_INVALID_TRANSITION`, `ERASURE_CONFLICT`, and `WITHDRAWAL_*`.
- `PUT /trees/:treeId/privacy-settings` adds `errors: string[]` (i18n keys) to its 422.

`204 No Content` responses have no body: `DELETE /trees/:id`, `DELETE /members/:id`, `DELETE /trees/:treeId/membership/:memberId`, `DELETE /relationships/:id`, `DELETE /comments/:commentId`, `POST /auth/logout`.

### 1.3 Guard vocabulary

| Notation | Implementation | Behaviour |
|---|---|---|
| `public` | no middleware | no token needed |
| `A` | `requireAuth` | 401 `UNAUTHORIZED` for missing/invalid/revoked/expired token or deleted account; 401 `ACCOUNT_DISABLED`; 403 `ACCOUNT_PENDING` |
| `A+O` | `requireAuth` + `requireOwner` | additionally requires `role='owner'` and `status='active'`; otherwise 403 `OWNER_REQUIRED` |
| `A+<action>` | `requireAuth` + `guardTreeAction(userId, treeId, action)` | 404 `NOT_FOUND` when the tree does not exist; 403 `FORBIDDEN_TREE` when the caller's role cannot perform `action` |
| `SL+<action>` | `requireAuthStatsLiving` + `guardTreeAction` | same as above, but the 401 path also sets `WWW-Authenticate: Bearer` (local wrapper used only by stats, duplicates, and merge routes) |
| `A+treeOwner` | `requireAuth` + `guardTreeOwner` | change-review decide endpoints; 404 tree, 403 `FORBIDDEN_TREE` unless the role is exactly `owner` |
| `A+subject` | `requireAuth` + `guardMemberSubjectOrOwner` | erasure/withdrawal; 404 `NOT_FOUND` if the member is missing, 403 `FORBIDDEN_MEMBER` if the caller is neither a tree manager nor the data subject |

`resolveTreeRole` reads the `TreeMember` row; an active installation owner (`User.role='owner'`) is treated as tree `owner` on every tree even without a membership row.

### 1.4 Tree role matrix (`src/lib/invitations/index.ts`, ADR 0002)

`TREE_ACTION_MATRIX` is the single source of truth: owner is allowed every action, editor is allowed reads and content writes, viewer is read-only.

| Action | owner | editor | viewer | Used by |
|---|---|---|---|---|
| `view_tree` | ✅ | ✅ | ✅ | tree read, members, relationships, stats, exports, privacy read, comments read, photo read |
| `create_member` | ✅ | ✅ | — | `POST /trees/:treeId/members` |
| `edit_member` | ✅ | ✅ | — | member update, photo write/delete, comment create, privacy write, merge, change propose |
| `delete_member` | ✅ | — | — | `DELETE /members/:id` |
| `create_relationship` | ✅ | ✅ | — | relationship create, change propose (relationship target) |
| `delete_relationship` | ✅ | — | — | `DELETE /relationships/:id` |
| `update_tree` | ✅ | — | — | `PUT /trees/:id` |
| `delete_tree` | ✅ | — | — | `DELETE /trees/:id` |
| `manage_invitations` | ✅ | — | — | invitations, consent ledger (owner path) |
| `manage_membership` | ✅ | — | — | membership CRUD, GEDCOM preview/apply/undo, citation upserts |
| `manage_share_links` | ✅ | — | — | share-link list/create/revoke |

`POST /trees/:treeId/calendar-token/rotate` and `DELETE /trees/:treeId/calendar-token` are stricter than the matrix: they accept `owner` **or** `editor` (403 `FORBIDDEN_TREE` with `(manage_calendar_token)` otherwise), because a viewer must not manage feed tokens.

### 1.5 Privacy and anti-enumeration conventions

- **RESN hidden** (`isResnHidden`): a member with `RESN CONFIDENTIAL`, `RESN LOCKED` (any hidden axis), or an unknown verbatim token answers `404 { code: 'NOT_FOUND', message: 'Member not found' }`, byte-identical to a missing member. In `GET /members/:id` this check runs **before** the tree guard; in `GET /trees/:treeId/members` it applies to every role, including owner.
- **RESN locked** (`isResnLocked`): `PUT /members/:id` and `DELETE /members/:id` answer `403 { code: 'MEMBER_LOCKED' }`.
- **Relationship privacy (v441/v445)**: for `viewer` role only, `GET /members/:id` reduces a member to a minimal shape, name-only (`relationshipMode: 'name-only'`), or an empty-name minimal shape (`'redact-full'`) outside the configured kinship distance. `GET /trees/:treeId/relationships` drops relationships that touch a hidden member and returns no indicator that anything was removed. Living members with `privacyStatus='private'` are excluded from `stats/distribution` and `stats/oldest-living`.
- **Posthumous public**: a deceased member past `posthumousYears` is returned in full regardless of distance (`isPosthumouslyPublic`).
- **Consent self-service**: every denial answers the same `403 { code: 'SELF_ONLY' }`; a missing member still answers 404 (deliberately, per code comment).
- **Erasure/withdrawal guard**: every denial answers `403 { code: 'FORBIDDEN_MEMBER' }` without revealing whether the member exists.
- **Share links**: unknown token and unknown tree both answer `404 SHARE_NOT_FOUND`; revoked answers `410 SHARE_REVOKED`.

### 1.6 Envelope conventions

Most handlers return an object envelope (`{ trees }`, `{ members }`, `{ invitation }`, `{ proposal }`, …). A handful return a bare array or bare object; each is flagged in its section and again in Known gaps.

---

## 2. Endpoint count reconciliation

| Source | Count |
|---|---|
| `grep -cE "^app\.(get\|post\|put\|patch\|delete)\(" server/index.ts` | **97** |
| Indented `app.post` in the `['approve','reject']` loop (`server/index.ts:2497`) — one statement, two registered paths | **+2** (`/approve`, `/reject`) |
| Erasure adapter (`GET`, `POST`, `DELETE /members/:memberId/erasure`) | **+3** |
| Withdrawal adapter (`GET`, `POST`, `DELETE /members/:memberId/withdrawal`) | **+3** |
| **Documented METHOD+PATH rows** | **105** |

In other words: 104 *registration statements* (97 grep matches + 1 loop statement + 6 adapter routes) produce 105 distinct METHOD+PATH pairs, because the merge-approval loop expands to two paths. `PATCH` is never used (the grep pattern includes it only for completeness), and no route is registered outside these four sites.

Per-domain row counts:

| Domain | Rows | Domain | Rows |
|---|---|---|---|
| Auth | 4 | Statistics | 16 |
| Admin & accounts | 6 | Calendar / reminders / ICS | 4 |
| Backups | 2 | Privacy settings | 2 |
| Notifications | 3 | Consent (owner + self) | 7 |
| Activity feed | 1 | Erasure | 3 |
| Digest | 3 | Withdrawal | 3 |
| Invitations | 4 | Share links | 6 |
| Change review | 5 | GEDCOM | 3 |
| Trees | 5 | Citation upserts | 3 |
| Tree membership | 3 | Portability exports | 2 |
| Members | 14 | Relationships | 3 |
| Comments | 3 | **Total** | **105** |

---

## 3. Auth

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| POST | `/auth/register` | `public` | `{ email, password, name, familyName?, invitationToken? }` | `201 { user, token }` on the bootstrap account; `202 { user, message }` for a pending account | 400 `VALIDATION_ERROR`, 404 `INVITATION_NOT_FOUND`, 409 `EMAIL_EXISTS`, 410 `INVITATION_EXPIRED` / `INVITATION_REVOKED` / `INVITATION_EXHAUSTED`, 429 `AUTH_RATE_LIMITED`, 500 `AUTH_ERROR` | `user` = `{ id, email, name, familyName, avatar, status, role, createdAt }` |
| POST | `/auth/login` | `public` | `{ email, password }` | `200 { user, token }` | 400 `VALIDATION_ERROR`, 401 `INVALID_CREDENTIALS`, 403 `ACCOUNT_PENDING` / `ACCOUNT_DISABLED`, 429 `AUTH_RATE_LIMITED`, 500 `AUTH_ERROR` | limiter is charged only after the body validates |
| GET | `/auth/session` | `A` | — | `200 { user }` | 401 `UNAUTHORIZED`, 401 `ACCOUNT_DISABLED`, 403 `ACCOUNT_PENDING`, 404 `NOT_FOUND`, 500 `AUTH_ERROR` | `getSession` maps 401/403/404 to `null` |
| POST | `/auth/logout` | `public` | — | `204` always | — | a broken/expired token is still 204; a valid token's `jti` is revoked |

- **Rate limits (`FixedWindowRateLimiter`)**: register = 10 requests / 60 min keyed `ip|register`; login = 20 requests / 5 min keyed `ip|login|<lowercased email>`. Both answer 429 with `Retry-After`.
- **Bootstrap rule (ADR 0002)**: the first account in an empty `User` table is created `active` + `owner` and receives a token immediately. Every later registration is created `pending`, gets no token, and waits for an owner.
- **Invitation gate is fail-closed**: with an `invitationToken`, an unknown token creates no account (404) and a dead token creates no account (410). The failed attempt is still appended to the event store.
- **Pending registration is one transaction**: `user.create` + `invitation.update` (usedCount/lastUsedAt) + `treeMember.create` commit together; then `invitation.used` and `account.pending_created` events are appended and one notification per active owner is projected.
- Password hashing is bcrypt with 12 rounds; tokens are signed with `JWT_SECRET` (the server refuses to boot in production with the default secret).

## 4. Admin & accounts

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| GET | `/admin/accounts` | `A+O` | — | `200 { accounts: AccountView[] }` | 403 `OWNER_REQUIRED`, 500 `ADMIN_ERROR` | `AccountView` = `{ id, email, name, familyName, avatar, role, status, createdAt }`, newest first |
| POST | `/admin/accounts/:id/activate` | `A+O` | — | `200 { account }` | 404 `NOT_FOUND`, 409 `INVALID_TRANSITION`, 500 `ADMIN_ERROR` | appends `account.activated`, then creates the target's notification |
| POST | `/admin/accounts/:id/disable` | `A+O` | — | `200 { account }` | 404 `NOT_FOUND`, 409 `INVALID_TRANSITION`, 403 `LAST_OWNER_GUARD` / `SELF_DISABLE_FORBIDDEN`, 500 `ADMIN_ERROR` | appends `account.disabled` only; no notification |
| POST | `/admin/accounts/:id/enable` | `A+O` | — | `200 { account }` | 404 `NOT_FOUND`, 409 `INVALID_TRANSITION`, 500 `ADMIN_ERROR` | only valid from `disabled`; reuses the activated notification |
| GET | `/admin/events` | `A+O` | `?type=<EventType>` (optional) | `200 { events: [{ type, actorUserId, familyTreeId, createdAt, payload }] }` | 400 `VALIDATION_ERROR`, 403 `OWNER_REQUIRED`, 500 `ADMIN_ERROR` | 50 most recent; no pagination, no write or delete surface |
| GET | `/admin/metrics/growth` | `A+O` | `?weeks=` (int, clamped 1..26, default 12) | `200 { weeks, treesWithActiveEditorPct }` | 400 `VALIDATION_ERROR`, 403 `OWNER_REQUIRED`, 500 `METRICS_ERROR` | read-only projection of the event store; rates rounded to 4 decimals at the boundary |

- `requireOwner` re-reads `role`/`status` on every request, so a role change or a disable takes effect on the caller's next call.
- `:action` in the adapter's `setAccountStatus` is exactly `activate`, `disable`, or `enable`; any other segment is an Express 404.
- `GET /admin/metrics/growth` counts trees with an active editor from live `TreeMember` rows, not from events, and never writes.

## 5. Backups

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| GET | `/backups` | `A+O` | — | `200 { backups: [{ name, sizeBytes, createdAt }] }` | 403 `OWNER_REQUIRED`, 500 `BACKUP_LIST_ERROR` | reads `BACKUP_DIR` (default `data/backups`), `.db` only, newest name first; a missing directory yields `[]` |
| POST | `/backups` | `A+O` | — | `200 { ok: true, path, pruned?: string[] }` | 403 `OWNER_REQUIRED`, 500 `BACKUP_FAILED` | one synchronous SQLite backup plus retention pass via `runBackup()` |

- Both routes are **interface-only**: no `RestAdapter` method and no UI caller exists.
- `startBackupScheduler()` also runs in-process every `BACKUP_INTERVAL_HOURS` (default 24; invalid values fall back to 24). `BACKUP_ON_BOOT=true` adds a boot pass.

## 6. Notifications

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| GET | `/notifications` | `A` | — | `200 { notifications: NotificationView[], unreadCount }` | 401, 500 `NOTIFICATION_ERROR` | caller's own rows only, 50 newest |
| POST | `/notifications/:id/read` | `A` | — | `200 { notification }` | 404 `NOT_FOUND`, 500 `NOTIFICATION_ERROR` | ownership is part of the lookup; idempotent (keeps the original `readAt`) |
| POST | `/notifications/read-all` | `A` | — | `200 { updated: number }` | 500 `NOTIFICATION_ERROR` | `updateMany` over the caller's unread rows |

- `NotificationView` = `{ id, type, payload, readAt, createdAt }`; `payload` is parsed JSON or `null`.
- Delivery is in-app only: no email, no push.

## 7. Activity feed

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| GET | `/activity-feed` | `A` | `?type=<EventType>`, `?limit=` (clamped 1..100, default 50), `?before=<opaque cursor>` | `200 { items: FeedItem[], nextCursor }` | 400 `VALIDATION_ERROR`, 500 `FEED_ERROR` | read-only projection; appends nothing |

- Keyset pagination on `(createdAt, id)`; replaying the same `before` cursor is idempotent.
- Visibility: events of trees the caller holds a `TreeMember` row on (any role), plus account events whose actor is the caller or whose payload contains the caller's id. Other people's account events never appear.
- `CHANGE_*` rows share tree scope but are fenced out of the feed until the deferred feed decision (ADR 0009).

## 8. Digest

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| GET | `/digest/weekly` | `A` | — | `200 { window: { startAt, endAt }, optIn, empty, subject, body }` | 401 `UNAUTHORIZED`, 500 `DIGEST_PREVIEW_ERROR` | preview of the last complete ISO week; works even when the caller has not opted in |
| PUT | `/digest/preferences` | `A` | `{ optIn: boolean }` | `200 { optIn }` | 400 `DIGEST_PREF_INVALID`, 500 `DIGEST_PREF_ERROR` | writes only the caller's `digestOptIn`; idempotent |
| POST | `/admin/digest/send` | `A+O` | — | `200 <run summary>` | 403 `OWNER_REQUIRED`, 503 `DIGEST_MAIL_DISABLED`, 500 `DIGEST_SEND_ERROR` | fails closed when `SMTP_URL` is unset |

- `startDigestScheduler()` is an hourly `setInterval` that only exists when a mailer is configured.

---

## 9. Invitations

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| POST | `/trees/:treeId/invitations` | `A+manage_invitations` | `{ type: 'personal' \| 'family', grantedRole: 'viewer' \| 'editor', channel?: 'manual' \| 'wa' \| 'email', maxUses? }` | `201 { invitation: InvitationSummary & { token, url } }` | 400 `VALIDATION_ERROR`, 403 `FORBIDDEN_TREE`, 404 `NOT_FOUND`, 500 `INVITATION_ERROR` | the only surface that ever returns the full token |
| GET | `/trees/:treeId/invitations` | `A+manage_invitations` | — | `200 { invitations: InvitationSummary[] }` | 403 `FORBIDDEN_TREE`, 404 `NOT_FOUND`, 500 `INVITATION_ERROR` | tokens are masked |
| POST | `/invitations/:id/revoke` | `A+manage_invitations` | — | `200 { invitation: InvitationSummary }` | 403 `FORBIDDEN_TREE`, 404 `INVITATION_NOT_FOUND`, 409 `INVITATION_ALREADY_REVOKED`, 500 `INVITATION_ERROR` | the tree is taken from the invitation row, not from the path |
| GET | `/invitations/:token/info` | `public` | — | `200 <InvitationContext>` | 404 `INVITATION_NOT_FOUND`, 410 `INVITATION_EXPIRED` / `INVITATION_REVOKED` / `INVITATION_EXHAUSTED`, 500 `INVITATION_ERROR` | unauthenticated, no PII beyond tree name, inviter name, expiry, remaining uses |

- `InvitationSummary` = `{ id, treeId, type, grantedRole, channel, state, failureCode, usedCount, maxUses, remainingUses, tokenMasked, expiresAt, revokedAt, lastUsedAt, createdAt }`.
- `grantedRole` cannot be `owner`: a `personal` invitation can only grant `viewer`, a `family` invitation can grant `viewer` or `editor`. `maxUses` is rejected for `personal` invitations (they are single use). `expiresAt` is computed by `computeExpiresAt(type, now)`.
- Creation appends an `invitation.created` event; revocation appends `invitation.revoked`.
- The public info endpoint is honest about dead links: 410 carries the specific failure code so the registration page can explain it.

## 10. Change review

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| POST | `/trees/:treeId/change-proposals` | `A+edit_member` (member) or `A+create_relationship` (relationship) | `{ targetType: 'member' \| 'relationship', targetId, afterJson, reasonNote? }` | `201 { proposal }`, or `201 { proposal, autoAccepted: true }` | 400 `VALIDATION_ERROR` / `CHANGE_PAYLOAD_INVALID`, 403 `FORBIDDEN_TREE`, 404 `CHANGE_TARGET_NOT_FOUND` / `NOT_FOUND`, 409 `CHANGE_APPLY_CONFLICT`, 410 `CHANGE_DISTINCT_TARGET_LOCKED` / `CHANGE_TARGET_GONE`, 500 `CHANGE_PROPOSAL_ERROR` | freezes `beforeJson` from the live row; notifies the tree's active owners |
| GET | `/trees/:treeId/change-proposals` | `A+view_tree` | — | `200 { role, proposals: ChangeProposalView[] }` | 403 `FORBIDDEN_TREE` (viewer is refused explicitly), 404 `NOT_FOUND`, 500 | owners see all proposals; editors see only their own; viewers get 403 |
| POST | `/change-proposals/:id/accept` | `A+treeOwner` | — | `200 { accepted: <proposalId> }` | 403 `FORBIDDEN_TREE`, 404 `CHANGE_PROPOSAL_NOT_FOUND`, 409 `CHANGE_ALREADY_DECIDED` / `CHANGE_APPLY_CONFLICT`, 410 `CHANGE_TARGET_GONE`, 500 | consumes the pending row first, then applies `afterJson` to the live record |
| POST | `/change-proposals/:id/reject` | `A+treeOwner` | `{ decisionNote }` (required, non-empty) | `200 { proposal }` | 400 `VALIDATION_ERROR`, 403, 404, 409 `CHANGE_ALREADY_DECIDED`, 500 | terminal; notifies the proposer |
| POST | `/change-proposals/:id/distinct` | `A+treeOwner` | `{ decisionNote? }` | `200 { proposal }` | 400 `VALIDATION_ERROR`, 403, 404, 409 `CHANGE_ALREADY_DECIDED`, 500 | terminal fence: the same `afterJson` on the same target is refused forever (410 on resubmission); **no** event is appended |

- `ChangeProposalView` = `{ id, treeId, proposerUserId, targetType, targetId, before, after, state, reasonNote, autoAccepted, decidedByUserId, decidedAt, decisionNote, createdAt, updatedAt }`.
- Auto-accept is disabled (`AUTO_ACCEPT_DEFAULT`) and editors never auto-accept; the branch exists but is not reachable with the current policy.
- Concurrency: `accept` deletes with `state='pending'` as its precondition, so two racing owners cannot both win; the loser reads `409 CHANGE_ALREADY_DECIDED`. The delete and the live-record write are **sequential calls, not one transaction** — if the write fails afterwards the proposal row is already gone, and the response is `410 CHANGE_TARGET_GONE` or `409 CHANGE_APPLY_CONFLICT`.
- `reject` and `distinct` also use `updateMany({ state: 'pending' })` as their precondition.

## 11. Trees

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| GET | `/trees` | `A` | — | `200 TreeView[]` (**bare array**) | 500 `TREE_ERROR` | installation owner sees every tree; everyone else only trees with a membership row; each row carries the caller's `role` |
| GET | `/trees/:id` | `A+view_tree` | — | `200 TreeView` | 403 `FORBIDDEN_TREE`, 404 `NOT_FOUND`, 500 | |
| POST | `/trees` | `A` | `{ name, description? }` | `201 TreeView` | 400 `VALIDATION_ERROR`, 500 `TREE_ERROR` | one transaction creates the tree and the creator's `owner` membership |
| PUT | `/trees/:id` | `A+update_tree` | `{ name?, description? }` | `200 TreeView` | 403 `FORBIDDEN_TREE`, 404 `NOT_FOUND`, 500 `TREE_ERROR` | no explicit body validation: whatever Prisma accepts is written |
| DELETE | `/trees/:id` | `A+delete_tree` | — | `204` | 403 `FORBIDDEN_TREE`, 404 `NOT_FOUND`, 500 `TREE_ERROR` | cascades per schema |

- `TreeView` = `{ id, name, description, memberCount, generationCount, thumbnail, lastUpdated, createdAt, role }`.
- `memberCount` and `generationCount` are computed per request from the `FamilyMember` table (`groupBy`), not read from the denormalised columns — the columns are known to be stale.

## 12. Tree membership

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| GET | `/trees/:treeId/membership` | `A+manage_membership` | — | `200 { members: MembershipView[] }` | 403 `FORBIDDEN_TREE`, 404 `NOT_FOUND`, 500 `MEMBERSHIP_ERROR` | joins `User` for email/name/status |
| PUT | `/trees/:treeId/membership/:memberId` | `A+manage_membership` | `{ role: 'owner' \| 'editor' \| 'viewer' }` | `200 { membership }` | 400 `VALIDATION_ERROR`, 403, 404 `MEMBERSHIP_NOT_FOUND`, 409 `TREE_LAST_OWNER_GUARD`, 500 | refuses demoting the last active tree owner |
| DELETE | `/trees/:treeId/membership/:memberId` | `A+manage_membership` | — | `204` | 403, 404 `MEMBERSHIP_NOT_FOUND`, 409 `TREE_LAST_OWNER_GUARD`, 500 | refuses removing the last active tree owner |

- `MembershipView` = `{ id, treeId, userId, role, email, name, userStatus, createdAt }`.
- The last-owner guard counts other `owner` memberships whose `user.status='active'`, so a disabled co-owner does not save the tree.
- Account-level disable is not guarded here: the membership row survives and comes back when the account is enabled.

---

## 13. Members

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| GET | `/trees/:treeId/members` | `A+view_tree` | `?q=`, `?living=true\|false`, `?marga=`, `?sort=name` (all optional) | `200 MemberView[]` (**bare array**, privacy-redacted per role) | 403 `FORBIDDEN_TREE`, 404 `NOT_FOUND`, 422 `INVALID_Q` / `INVALID_LIVING` / `INVALID_MARGA` / `INVALID_SORT`, 500 `MEMBER_ERROR` | filters run in SQL; `sort=name` sorts in memory with `localeCompare('id')` |
| POST | `/trees/:treeId/members` | `A+create_member` | `{ name, ...MemberWritableFields }` | `201 MemberView` | 400 `VALIDATION_ERROR`, 403, 404, 500 `MEMBER_ERROR` | allowlist write (`MEMBER_WRITABLE_FIELDS`); unknown keys are dropped silently; `sexGed` is accepted explicitly |
| GET | `/members/:id` | `A` then `A+view_tree` | — | `200 MemberView` or a reduced/minimal member | 404 `NOT_FOUND` (absent **or** RESN-hidden), 403 `FORBIDDEN_TREE`, 500 `MEMBER_ERROR` | RESN-hidden 404 runs before the tree guard |
| PUT | `/members/:id` | `A` then `A+edit_member` | `{ ...MemberWritableFields, haulOverrideDate? }` | `200 MemberView` | 404 `NOT_FOUND`, 403 `MEMBER_LOCKED` / `FORBIDDEN_TREE`, 422 `INVALID_HAUL_DATE` / `HAUL_OVERRIDE_ON_LIVING`, 500 | RESN-lock check runs before the tree guard; empty `birthDate` is dropped |
| DELETE | `/members/:id` | `A` then `A+delete_member` | — | `204` | 404 `NOT_FOUND`, 403 `MEMBER_LOCKED` / `FORBIDDEN_TREE`, 500 | deletes the stored photo file first (best effort) |
| GET | `/trees/:treeId/members/duplicates` | `SL+view_tree` | `?name=` (required), `?birthDate=`, `?marga=` | `200 { candidates }` | 422 `INVALID_NAME` / `INVALID_BIRTH_DATE` / `INVALID_MARGA`, 403, 404, 500 `DUPLICATES_ERROR` | read-only, pure `findDuplicateCandidates` |
| POST | `/trees/:treeId/members/:memberId/merge` | `SL+edit_member` | `{ targetId, confirmName }` | `200 { merged: true, primaryId }` or `202 { approvalId, status: 'PENDING', reasons }` | 404 `NOT_FOUND`, 422 `INVALID_TARGET` / `INVALID_CONFIRM_NAME` / `MERGE_SELF` / `CONFIRM_NAME_MISMATCH` / `ALREADY_MERGED` / `MERGE_CYCLE`, 500 `MERGE_ERROR` | risky merges are queued as a `MergeApproval` row with a 7-day expiry instead of executing |
| POST | `/trees/:treeId/members/:memberId/unmerge` | `SL+edit_member` | — | `200 { unmerged: true, duplicateId }` | 404 `NOT_FOUND`, 422 `NOT_MERGED` / `NO_MERGE_JOURNAL` / `PRIMARY_MISSING` / `PRIMARY_MERGED` / `JOURNAL_MISMATCH`, 500 `UNMERGE_ERROR` | reverses the merge journal exactly, in one `$transaction` |
| POST | `/trees/:treeId/merge-approvals/:approvalId/approve` | `SL+edit_member` | — | `200 { approvalId, status: 'EXECUTED', deciderId, decidedAt, primaryId }` | 404 `NOT_FOUND`, 422 `CANNOT_APPROVE_OWN_REQUEST` / `ALREADY_DECIDED` / `EXPIRED` / `PLAN_MISMATCH`, 500 `MERGE_APPROVAL_ERROR` | re-computes the plan and refuses if it drifted from the stored `planStats` |
| POST | `/trees/:treeId/merge-approvals/:approvalId/reject` | `SL+edit_member` | — | `200 { approvalId, status: 'REJECTED', deciderId, decidedAt }` | 404 `NOT_FOUND`, 422 `CANNOT_APPROVE_OWN_REQUEST` / `ALREADY_DECIDED` / `EXPIRED`, 500 | same guard set as approve |
| GET | `/trees/:treeId/merge-approvals` | `SL+edit_member` | `?status=` (optional, free string) | `200 { approvals }` | 403 `FORBIDDEN_TREE`, 404, 500 `MERGE_APPROVAL_LIST_ERROR` | viewer cannot list the approval queue |
| POST | `/members/:id/photo` | `A+edit_member` | multipart field `photo` **or** JSON `{ photoBase64 }` | `200 { ok: true, photoUrl, member }` | 404 `NOT_FOUND`, 403 `FORBIDDEN_TREE`, 422 `NO_PAYLOAD` / `EMPTY_FILE` / `TOO_LARGE` / `NOT_AN_IMAGE`, 500 `PHOTO_UPLOAD_ERROR` | raw body limit 12 MB, validated 10 MB; server-generated UUID filename; old file unlinked |
| GET | `/members/:id/photo` | `A+view_tree` | — | `200` raw image bytes (`image/jpeg` / `image/png` / `image/webp`) | 404 `NOT_FOUND`, 403 `FORBIDDEN_TREE`, 500 `PHOTO_GET_ERROR` | `Cache-Control: private, max-age=60` |
| DELETE | `/members/:id/photo` | `A+edit_member` | — | `200 { ok: true, member }` | 404 `NOT_FOUND`, 403 `FORBIDDEN_TREE`, 500 `PHOTO_DELETE_ERROR` | deletes the file and nulls `photoUrl` |

- `MemberView` = `{ id, treeId, name, nickname, birthDate, deathDate, haulOverrideDate, birthPlace, currentLocation, profession, education, gender, sexGed, associations, photoUrl, email, phone, isAlive, generation, maritalStatus, notes, createdAt, updatedAt }`.
- For a `viewer`, a member row can instead be a minimal object `{ id, treeId, name, isAlive, generation, gender }` (name kept under `relationshipMode='name-only'`, name blanked to `''` under `'redact-full'`) or a reduced in-range shape derived from `{ id, treeId, name, isAlive, privacyStatus, generation, gender }`. Owners and editors always receive the full row.
- **Merge is atomic**: relation rewires, relation deletes, genealogy/life-event reassignment, the `mergedIntoId`/`mergedAt` stamp, and the merge journal all commit in one `prisma.$transaction`. The duplicate row is never deleted — it is stamped, so the merge stays explainable and reversible.
- **Approval execution is atomic**: the same operations plus the `MergeApproval.status='EXECUTED'` update commit in one transaction. Self-approval is refused (422), and expired approvals flip to `EXPIRED` before answering.
- `confirmName` is the mis-click lock: it must equal the target member's `name` exactly.

## 14. Portability exports

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| GET | `/trees/:treeId/export/json` | `A+view_tree` (`mode=full` also needs role `owner`) | `?mode=clean\|full` (default `clean`) | `200` JSON attachment, schema `stemmagraph-tree-export/1` | 403 `FORBIDDEN_FULL_EXPORT` / `FORBIDDEN_TREE`, 404 `NOT_FOUND`, 422 `INVALID_MODE`, 500 `EXPORT_JSON_ERROR` | headers: `Content-Disposition`, `nosniff`, `no-store`, `no-referrer`; filename sanitised with a strict regex |
| GET | `/trees/:treeId/export/photos` | `A+view_tree` (`mode=full` also needs role `owner`) | `?mode=clean\|full` | `200` ZIP attachment with `manifest.json` (`stemmagraph-photo-export/1`) | 403, 404, 422 `INVALID_MODE` / `AGGREGATE_LIMIT` (with `totalBytes`, `limitBytes`), 500 `EXPORT_PHOTOS_ERROR` | photos read from `PHOTO_UPLOADS_DIR` only; missing files are recorded as `file_not_found` in the manifest, not fatal |

- Privacy gate for both: in `clean` mode, living members without a shared consent (and members whose life/consent status is NULL or ambiguous) are redacted; contact fields are always dropped.
- **Neither route has a `RestAdapter` method.** `ExportControls.tsx` calls them with a direct `fetch('/api/v1/trees/:id/export/...')`, so they work in the UI but bypass the adapter contract.

## 15. Relationships

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| GET | `/trees/:treeId/relationships` | `A+view_tree` | — | `200 RelationshipView[]` (**bare array**) | 403 `FORBIDDEN_TREE`, 404 `NOT_FOUND`, 500 `RELATIONSHIP_ERROR` | viewer rows are filtered by relationship privacy with no count indicator |
| POST | `/trees/:treeId/relationships` | `A+create_relationship` | `{ memberId, relatedId, type: 'spouse' \| 'parent' \| 'child' \| 'sibling' }` | `201 RelationshipView` | 400 `VALIDATION_ERROR`, 403, 404 `NOT_FOUND`, 422 `SELF_RELATIONSHIP`, 500 | both endpoints must belong to the path tree (BOLA check) |
| DELETE | `/relationships/:id` | `A+delete_relationship` | — | `204` | 404 `NOT_FOUND`, 403 `FORBIDDEN_TREE`, 500 | owner-only per matrix |

- `RelationshipView` = `{ id, treeId, memberId, relatedId, type }`.
- Relation semantics used by stats: `type='parent'` means `memberId` is the parent of `relatedId`; `type='child'` is the inverse; `sibling`/`spouse` are ignored by parent-edge aggregations.

## 16. Comments

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| POST | `/members/:memberId/comments` | `A+edit_member` | `{ body }` (1..2000 chars) | `201 { comment }` | 400 `VALIDATION_ERROR`, 403, 404 `MEMBER_NOT_FOUND`, 500 `COMMENT_ERROR` | owner or editor only |
| GET | `/members/:memberId/comments` | `A+view_tree` | `?limit=` (1..50, default 20), `?after=<base64 cursor>` | `200 { comments, nextCursor }` | 400 `VALIDATION_ERROR` (bad cursor), 403, 404 `MEMBER_NOT_FOUND`, 500 | keyset on `(createdAt, id)` desc; cursor is `base64(createdAtISO + '\|' + id)`; carries `userName` |
| DELETE | `/comments/:commentId` | `A` then author check | — | `204` | 404 `COMMENT_NOT_FOUND`, 403 `FORBIDDEN`, 500 | the author may always delete; anyone else must hold tree role `owner` |

- `CommentView` = `{ id, memberId, userId, body, createdAt, userName? }`.
- Any signed-in user can call DELETE; the authorization is "author OR tree owner", not a `TreeAction`.

---

## 17. Statistics

Every row below uses `SL+view_tree` (401 carries `WWW-Authenticate: Bearer`, 403 is `FORBIDDEN_TREE`, 404 is a missing tree) and sets `Cache-Control: private, no-cache`. All rows except `stats/distribution` also set an `ETag`, and a matching `If-None-Match` answers `304` with no body (`stats/distribution` has no ETag). All payloads are aggregate and contain no per-member PII except the `id` field the contracts explicitly allow.

| METHOD | PATH | REQUEST | RESPONSE | EXTRA ERRORS | NOTES |
|---|---|---|---|---|---|
| GET | `/trees/:treeId/stats/living` | `?lang=` (optional) | `{ total, living, deceased, unknownBirthDate, generations: { min, max }, avgLifespanYears, ageBuckets, avgLifespanLabel }` | 500 `LIVING_STATS_ERROR` | strong ETag; `ageBuckets` keys are `0-17`, `18-30`, `31-45`, `46-60`, `61-75`, `76+` |
| GET | `/trees/:treeId/stats/distribution` | — | `{ countries: [{ country, count, regions }], totalWithPlace, excludedNoPlace }` | 500 `DISTRIBUTION_STATS_ERROR` | k-anonymity k=3: countries and regions below 3 are dropped; living `private` members excluded |
| GET | `/trees/:treeId/stats/birthdays/upcoming` | `?days=1..365` (default 30) | `UpcomingBirthdayEntry[]` (**bare array**) | 422 `INVALID_DAYS`, 500 `BIRTHDAYS_ERROR` | weak ETag; entries `{ personId, displayName, birthDate, nextBirthday, daysUntil, turningAge }` |
| GET | `/trees/:treeId/stats/anniversaries/upcoming` | `?days=1..365` (default 30) | `UpcomingAnniversaryEntry[]` (**bare array**) | 422 `INVALID_DAYS`, 500 `ANNIVERSARIES_ERROR` | weak ETag; living couples only, exact `MARRIAGE` dates |
| GET | `/trees/:treeId/stats/citation-coverage` | — | `{ coverage }` | 500 `CITATION_COVERAGE_ERROR` | weak ETag; percentage covered by a citation |
| GET | `/trees/:treeId/stats/generations` | — | `{ generationCount }` | 500 `GENERATIONS_ERROR` | strong ETag |
| GET | `/trees/:treeId/stats/family-size` | — | `{ average, median, max, distribution: { zero, oneToTwo, threeToFour, fivePlus }, familyCount, excludedCount }` | 500 `FAMILY_SIZE_ERROR` | strong ETag; empty tree returns the zero payload |
| GET | `/trees/:treeId/stats/oldest-living` | `?topN=1..50` (default 10) | `{ results: [{ id, ageYears }] }` | 400 `INVALID_TOP_N`, 500 `OLDEST_LIVING_API_ERROR` | living and not `private` only |
| GET | `/trees/:treeId/places/distribution` | — | `{ points: [{ lat, lng, count }], totalPlaced, excludedNoCoords }` | 500 `PLACES_DISTRIBUTION_ERROR` | coordinates rounded to 2 decimals (≈1.1 km cells) |
| GET | `/trees/:treeId/stats/births-by-century` | — | `{ centuries: [{ century, count }], total, undated }` | 500 `BIRTHS_BY_CENTURY_ERROR` | strong ETag; reads `LifeEvent` `BIRTH` rows |
| GET | `/trees/:treeId/stats/deaths-by-century` | — | `{ centuries, total, undated }` | 500 `DEATHS_BY_CENTURY_ERROR` | `LifeEvent` `DEATH` |
| GET | `/trees/:treeId/stats/weddings-by-century` | — | `{ centuries, total, undated }` | 500 `WEDDINGS_BY_CENTURY_ERROR` | `LifeEvent` `MARRIAGE` with a partner |
| GET | `/trees/:treeId/stats/divorces-by-century` | — | `{ centuries, total, undated }` | 500 `DIVORCES_BY_CENTURY_ERROR` | `LifeEvent` `DIVORCE` with a partner |
| GET | `/trees/:treeId/stats/marriage-months` | — | `{ countsByMonth, marriageCount, excludedCount }` | 500 `MARRIAGE_MONTHS_ERROR` | `countsByMonth` has the 12 GEDCOM keys `JAN`..`DEC` |
| GET | `/trees/:treeId/stats/tree-health` | `?rootId=` (**required**), `?maxGenerations=1..20` (default 8) | `{ rootId, maxGenerations, generationDepth: { ancestral, descendant }, pedigreeCompleteness: [{ generation, known, total, fraction }] }` | 400 `TREE_HEALTH_ROOT_REQUIRED` / `TREE_HEALTH_MAXGEN_INVALID`, 404 `ROOT_NOT_FOUND`, 500 `TREE_HEALTH_ERROR` | the only stats route that 404s on a per-member condition |
| GET | `/trees/:treeId/stats/children-per-family` | — | `{ distribution: [{ children, familyCount }], familyCount, average }` | 500 `CHILDREN_PER_FAMILY_ERROR` | tree-wide, no query params |

- The four `*-by-century` routes switch source with `STATS_READ_SOURCE` (`entity` default, `legacy` for instant rollback); path and response shape are identical in both modes.
- Family units for `family-size` and `children-per-family` are derived by `buildFamilyUnits` (parent-set key first, then spouse-only pairs without children).
- `GET /stats/living` is the one stats route whose payload the UI does **not** call: `StatsSidebar` imports the pure `computeLivingStats` module and computes locally.

## 18. Calendar, reminders, and ICS

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| GET | `/trees/:treeId/reminders/upcoming` | `SL+view_tree` | `?days=1..365` (default 30) | `NextAnniversaryEntry[]` (**bare array**) | 422 `INVALID_DAYS`, 403, 404, 500 `REMINDERS_ERROR` | merges birthdays, wedding anniversaries, and haul (death) dates; weak ETag |
| GET | `/trees/:treeId/calendar.ics` | `public` with `?token=` | `?token=<icsFeedToken>` | `200` `text/calendar; charset=utf-8` (RFC 5545) | 404 `text/plain` for unknown/empty/expired token | no JWT: calendar clients cannot log in; a rotated-out token stays valid for a 7-day grace (`icsFeedTokenPrev`) |
| POST | `/trees/:treeId/calendar-token/rotate` | `A` (role `owner` or `editor`) | — | `200 { token }` | 404 `NOT_FOUND`, 403 `FORBIDDEN_TREE`, 500 `INTERNAL_ERROR` | returns the full token exactly once; the previous token is demoted to `icsFeedTokenPrev` |
| DELETE | `/trees/:treeId/calendar-token` | `A` (role `owner` or `editor`) | — | `200 { revoked: true }` | 404 `NOT_FOUND`, 403 `FORBIDDEN_TREE`, 500 `INTERNAL_ERROR` | clears both the active and the prev token, killing the feed |

- Reminder entries are `{ kind: 'birthday' \| 'wedding' \| 'haul', refId, displayName, date, nextDate, daysUntil, yearsCompleted }`.
- `calendar.ics` builds a two-year horizon (`days=730`) and sets `Referrer-Policy: no-referrer`, `Cache-Control: private, no-cache`, and a weak `ETag`. Haul uses `haulOverrideDate` when set, else `deathDate`.
- A bad token answers `404 Not Found` as `text/plain` — deliberately not 401 — so tree existence cannot be probed from the response class.
- `startIcsTokenRotationScheduler()` runs hourly and rotates any active token older than `ICS_TOKEN_MAX_AGE_DAYS` (90) through the same demote-to-prev path.

## 19. Privacy settings

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| GET | `/trees/:treeId/privacy-settings` | `A+view_tree` | — | `200 { relationshipSteps, relationshipMode, posthumousYears }` | 403 `FORBIDDEN_TREE`, 404 `NOT_FOUND`, 500 `PRIVACY_SETTINGS_ERROR` | effective settings; defaults apply when no row exists |
| PUT | `/trees/:treeId/privacy-settings` | `A+edit_member` | `{ relationshipSteps?, relationshipMode?, posthumousYears? }` | `200 { relationshipSteps, relationshipMode, posthumousYears }` | 422 `INVALID_PRIVACY_SETTINGS` (+ `errors: string[]`), 403, 404, 500 | validated by `normalizeFamilyPrivacySettings`; upsert 1:1; no cache |

- `relationshipMode` values are validated by the pure module; out-of-range values come back as 422 with i18n error keys, not as a 400.
- Every read of the settings is a direct DB query per request — there is no application-level cache, so a change applies to the next request without a deploy.

---

## 20. Consent

### 20.1 Owner path (tree `manage_invitations`, i.e. owner only)

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| GET | `/members/:memberId/consent` | `A+manage_invitations` | — | `200 { records, granted }` | 404 `NOT_FOUND`, 403 `FORBIDDEN_TREE`, 409 `CONSENT_INVALID_TRANSITION`, 500 `CONSENT_ERROR` | replays the ledger through the pure reducer |
| GET | `/members/:memberId/consent/audit-export` | `A+manage_invitations` | — | `200` `text/csv` attachment `consent-audit-<id>.csv` | 404 `NOT_FOUND`, 403, 500 `AUDIT_EXPORT_ERROR` | reconstructs the audit trail, drops no-op rows, sanitises CRLF |
| POST | `/members/:memberId/consent` | `A+manage_invitations` | `{ action: 'grant' \| 'revoke' \| 'regrant', scope, note? }` | `201 { record, granted, privacyStatus }`; `200` for an idempotent no-op revoke | 400 `CONSENT_ACTION_INVALID` / `CONSENT_SCOPE_REQUIRED` / `CONSENT_NOTE_INVALID` / `VALIDATION_ERROR`, 404 `NOT_FOUND`, 403, 409 `CONSENT_INVALID_TRANSITION`, 500 | `grant`/`regrant` set `privacyStatus='shared'`, `revoke` sets `'private'` |

### 20.2 Self-service path (data subject only)

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| GET | `/consent/self/members` | `A` | — | `200 { members: [{ memberId, treeId, treeName, granted, lastAction, lastAt }] }` | 500 `CONSENT_ERROR` | lists only members whose `email` matches the caller's account email (trim + lowercase) |
| GET | `/members/:memberId/consent/self` | `A` + self check | — | `200 { records, granted }` | 404 `NOT_FOUND`, 403 `SELF_ONLY`, 409, 500 | |
| GET | `/members/:memberId/consent/self/events` | `A` + self check | — | `200 { records: <raw ledger rows> }` | 404 `NOT_FOUND`, 403 `SELF_ONLY`, 409, 500 | raw rows (`id, memberId, action, scope, note, at`), not the reduced shape siblings return |
| POST | `/members/:memberId/consent/self` | `A` + self check | `{ action, scope, note? }` | `201 { record, granted, privacyStatus }`; `200` for an idempotent no-op revoke | 400 (`CONSENT_*` / `VALIDATION_ERROR`), 404 `NOT_FOUND`, 403 `SELF_ONLY`, 409, 500 | same reducer and audit emission as the owner path, with the subject as actor |

- The self check is `resolveSelfConsentAccess` (account email vs member email); every denial is `403 SELF_ONLY` so the response cannot reveal whether the member exists. A missing member is still 404.
- **Idempotent revoke (ADR 0015)**: a `revoke` when no grant is active returns `200` with the last ledger record and the current `privacyStatus`, writes **no** ledger row, but still appends an audit row with `noop: true`.
- **Ledger writes are transactional**: read + replay + `consentRecord.create` + `familyMember.privacyStatus` update commit in one `$transaction`, which closes the double-revoke/grant-after-revoke race.
- Event and notification emission (`safeEmitConsentEvent`) happens after commit and is contained: a failure is logged and never turns a committed consent decision into an error.
- A corrupt ledger is a domain conflict (`409 CONSENT_INVALID_TRANSITION`), never a 500; broken infrastructure is a 500.

## 21. Erasure

Guard for all three rows: `A+subject` (`requireAuth` then `guardMemberSubjectOrOwner`). 404 `NOT_FOUND` when the member is missing, 403 `FORBIDDEN_MEMBER` when the caller is neither a tree manager (`manage_invitations`) nor the subject.

| METHOD | PATH | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|
| GET | `/members/:memberId/erasure` | — | `200 { status: 200, request: ErasureRequest }` | 404 `not_found`, 409 `ERASURE_CONFLICT`, 500 `internal` | replays `erasure.requested/completed/cancelled` events |
| POST | `/members/:memberId/erasure` | `{ action: 'cancel' }` to cancel; any other/empty body requests erasure | `201 { status: 201, request }` for a request; `200 { status: 200, request }` for a cancel | 404 `not_found`, 409 `ERASURE_CONFLICT`, 400 `invalid_body`, 500 `internal` | `request` = `{ memberId, requestedAt, dueAt, status: 'REQUESTED' \| 'COMPLETED' \| 'CANCELLED', completedAt?, cancelledAt? }`; 30-day deadline |
| DELETE | `/members/:memberId/erasure` | — | `200 { status: 200, request }` | 404 `not_found`, 409 `ERASURE_CONFLICT`, 500 `internal` | cancel shortcut, same as `POST { action: 'cancel' }` |

- The `status` field in the body is the numeric HTTP status repeated inside the payload; `request` is the replayed ledger state. The client adapter reads `body.status` and `body.request` (`getErasure`, `requestErasure`, `cancelErasure`), and maps 404 to `status: 'none'`.
- Two different 404s exist: the guard answers uppercase `NOT_FOUND` when the member does not exist, while the router answers lowercase `not_found` when the member exists but has no erasure request.
- Every write appends one event to the `Event` ledger; payloads are encrypted with the tree DEK when the member's tree can be resolved (fail-open to plaintext otherwise).
- After a successful event append, owner notifications are emitted fire-and-log; their failure never fails the route.

## 22. Withdrawal

Guard for all three rows: `A+subject`, identical to erasure.

| METHOD | PATH | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|
| GET | `/members/:memberId/withdrawal` | — | `200 WithdrawalState` | 404 `not_found`, 409 `WITHDRAWAL_CONFLICT`, 500 `internal` | `none` stage is a 404, not an empty 200 |
| POST | `/members/:memberId/withdrawal` | `{ action?: 'request' \| 'extend' \| 'refuse' \| 'resolve', reason?, complaintInfo? }` (absent body = request) | `201 WithdrawalState` for `request`; `200 WithdrawalState` for the other three | 400 `invalid_body`, 404 `not_found`, 409 `WITHDRAWAL_INVALID_TRANSITION` / `WITHDRAWAL_CONFLICT`, 500 | `extend` needs a non-empty `reason`; `refuse` needs `reason` and `complaintInfo` |
| DELETE | `/members/:memberId/withdrawal` | — | `200 WithdrawalState` | 404 `not_found`, 409 `WITHDRAWAL_CONFLICT`, 500 | equivalent to `POST { action: 'resolve' }` |

- `WithdrawalState` = `{ stage: 'none' \| 'pending' \| 'refused' \| 'resolved', requestedAt, dueAt, refusalReason, complaintInfo }`; the due date is 30 days after the request (GDPR Art. 12(3)).
- As with erasure, a missing member is the guard's uppercase `NOT_FOUND`; a missing withdrawal request is the router's lowercase `not_found`.
- Transitions are validated by the pure module: a second `request` while `pending`/`refused`, or `extend`/`refuse` outside `pending`, is `409 WITHDRAWAL_INVALID_TRANSITION`.
- **There is no client adapter method and no UI caller for any withdrawal route** — the surface exists server-side only.

---

## 23. Share links

### 23.1 Public surfaces (no auth, rate limited)

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| GET | `/share/:token` | `public` | optional header `x-share-password` for `mode='password'` links | `200 { link: { mode }, payload: { tree, members, relationships } }` | 401 `SHARE_PASSWORD_REQUIRED` / `SHARE_PASSWORD_INVALID`, 404 `SHARE_NOT_FOUND`, 410 `SHARE_REVOKED`, 429 `SHARE_RATE_LIMITED`, 500 `SHARE_ERROR` | updates `lastUsedAt` on every successful read |
| GET | `/share/:token/og-image` | `public` | — | `200` `image/svg+xml` (or `image/png` when `SHARE_OG_FORMAT=png`) | 404 `SHARE_NOT_FOUND`, 410 `SHARE_REVOKED`, 429, 500 | password links render a generic title, never the tree name |
| GET | `/share/:token/preview` | `public` | — | `200` `text/html` with Open Graph and Twitter meta tags | 404, 410, 429, 500 | same generic-title rule for password links |

- Rate limits (`FixedWindowRateLimiter`, keyed `ip|<token>|<purpose>`): plain read = 30 / 60 s; OG image = 60 / 60 s; preview = 60 / 60 s; password verification = 10 / 60 s (charged only for password-mode links, in addition to the read limit). 429 sets `Retry-After`.
- The payload builder (`buildPublicTreePayload`) routes every member through the export privacy gate: living or ambiguous members are redacted, contact fields are dropped for everyone, and notes are never selected.
- OG image and preview responses use `Cache-Control: public, max-age=300`.
- **No client adapter method exists** for any of the three public surfaces; they are consumed by external visitors and crawlers, not by the SPA.

### 23.2 Management (`manage_share_links`, i.e. owner only)

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| GET | `/trees/:treeId/share-links` | `A+manage_share_links` | — | `200 { shareLinks: ShareLinkSummary[] }` | 403 `FORBIDDEN_TREE`, 404 `NOT_FOUND`, 500 `SHARE_ERROR` | every token is masked |
| POST | `/trees/:treeId/share-links` | `A+manage_share_links` | `{ mode: 'public' \| 'password', password? }` | `201 { id, treeId, mode, token, state: 'active', tokenMasked, createdAt }` | 400 `VALIDATION_ERROR`, 403, 404, 500 | password mode requires 8..72 chars and is bcrypt-hashed; the full token appears exactly once |
| POST | `/share-links/:id/revoke` | `A+manage_share_links` | — | `200 { shareLink: ShareLinkSummary }` | 404 `SHARE_LINK_NOT_FOUND`, 403, 409 `SHARE_LINK_ALREADY_REVOKED`, 500 | soft revoke: stamps `revokedAt`; the public gate then answers 410 everywhere |

- `ShareLinkSummary` = `{ id, treeId, mode, state: 'active' \| 'revoked', tokenMasked, createdAt, lastUsedAt, revokedAt }`.
- Revocation is a stamp, never a delete, so an old link stays explainable; `resolveShareAccess` refuses a revoked row before it even checks the tree.

## 24. GEDCOM

All three routes use `A+manage_membership` (owner only) and parse multipart field `file` (`.ged` / `.gdz`) from a raw body capped at 12 MB.

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| POST | `/trees/:treeId/gedcom/preview` | `A+manage_membership` | multipart `file` (≤10 MB) | `200 { ok: true, dryRun: true, uploadKind, summary, plan, planTruncated, planTotal, gateRejects, parseWarningCount }` | 400 `GEDCOM_BAD_REQUEST` / `GEDCOM_NO_FILE` / `GEDCOM_NO_FILENAME` / `GEDCOM_BAD_EXTENSION` / `GEDCOM_INVALID_ARCHIVE` / `GEDCOM_MALFORMED` / `GEDCOM_INVALID_CHARSET`, 403, 404, 413 `GEDCOM_TOO_LARGE`, 500 `GEDCOM_PREVIEW_ERROR` | pure dry run: no database write; plan preview capped at 200 entries, gate rejects at 50 |
| POST | `/trees/:treeId/gedcom/apply` | `A+manage_membership` | multipart `file` (≤10 MB) | `200 { summary, applied, undo: { token, expiresAt } }` | 400 `INVALID_GEDCOM` / `GEDCOM_INVALID_CHARSET`, 403, 404, 413 `GEDCOM_TOO_LARGE`, 500 `GEDCOM_APPLY_ERROR` | snapshot taken **before** the transaction; one `prisma.$transaction` applies members then relations |
| POST | `/trees/:treeId/gedcom/undo` | `A+manage_membership` | `{ token }` | `200 { restored: true, summary }` | 404 `NO_PENDING_UNDO`, 410 `UNDO_EXPIRED`, 403 `UNDO_TOKEN_MISMATCH`, 500 `UNDO_RESTORE_FAILED` | restores the SQLite snapshot via `better-sqlite3`; one-shot: registry and snapshot are deleted after success |

- `summary` = `{ total, new, matchCandidate, skipped, gateRejectCount, livingAffected }`.
- `applied` = `{ createdMembers, duplicateXrefs, failedMembers, createdRelations, skippedRelations, failedRelations, memberWarnings }` — partial failures are reported honestly instead of aborting the whole import.
- The charset gate (`GEDCOM_INVALID_CHARSET`) runs before the vendor parser and reports the first offending byte offset as `offset`.
- Snapshot files live in `data/gedcom-snapshots`; the per-tree undo registry is `data/gedcom-undo/<treeId>.json` with a 24-hour TTL. A new apply overwrites the registry and deletes the previous snapshot, so only the most recent apply is undoable.
- The apply snapshot is written **outside** Prisma; if the snapshot write fails the route answers 500 without writing anything.

## 25. Citation upserts

All three routes use `A+manage_membership` (the same permission as `/gedcom/apply`, because they are the tail of the import pipeline) and are idempotent find-or-create PUTs.

| METHOD | PATH | GUARD | REQUEST | RESPONSE | ERRORS | NOTES |
|---|---|---|---|---|---|---|
| PUT | `/trees/:treeId/sources/upsert` | `A+manage_membership` | `{ pointer }` | `200 { id }` | 400 `invalid_body`, 403, 404, 500 `SOURCE_UPSERT_FAILED` | keyed on `(treeId, title=pointer)` |
| PUT | `/trees/:treeId/citations/upsert` | `A+manage_membership` | `{ sourceId, memberId, eventType: 'BIRTH' \| 'DEATH' \| 'MARRIAGE' \| 'DIVORCE', page?, note?, quay? }` | `200 { id }` | 400 `invalid_body`, 403, 404 `NOT_FOUND`, 500 `CITATION_UPSERT_FAILED` | keyed on `(sourceId, qualifier=page, transcription=note)`; `quay='3'` → `primary`, else `secondary` |
| PUT | `/trees/:treeId/life-events/upsert` | `A+manage_membership` | `{ memberId, eventType, partnerMemberId?, citationId? }` | `200 { id }` | 400 `invalid_body`, 403, 404 `NOT_FOUND`, 500 `LIFE_EVENT_UPSERT_FAILED` | keyed on `(treeId, memberId, eventType, partnerMemberId)`; also maintains the `LifeEventCitation` join |

- BOLA: every referenced row must belong to the path tree (`source.treeId`, `member.treeId`, partner, and citation-via-source). A foreign row answers `404 NOT_FOUND`, never `403`.
- These routes exist for the import tail (`CitationApi` in `src/lib/adapters/types.ts`, called by `RestAdapter` after `applyImportPlan`); the adapter swallows failures and returns `''`/`undefined`, so a failed upsert never aborts the import.

---

## 26. Known gaps

### 26.1 Endpoints with no client adapter method (25 of 105)

| Endpoint | Why it is adapter-less |
|---|---|
| `GET /backups`, `POST /backups` | ops-only; no UI caller |
| `GET /admin/events` | owner debug/audit surface; adapter has no method |
| `POST /admin/digest/send` | manual ops trigger; scheduler handles normal sends |
| `GET /members/:memberId/consent/audit-export` | raw CSV download; adapter only routes JSON |
| `GET`, `POST`, `DELETE /members/:memberId/withdrawal` | server-only compliance flow; no UI caller at all |
| `GET /trees/:treeId/export/json`, `GET /trees/:treeId/export/photos` | UI calls them with a direct `fetch` from `ExportControls.tsx` |
| `GET /trees/:treeId/stats/living` | `StatsSidebar` computes locally with `computeLivingStats` |
| `GET /trees/:treeId/stats/birthdays/upcoming` | no adapter method and no UI caller |
| `GET /trees/:treeId/reminders/upcoming` | no adapter method and no UI caller |
| `GET /trees/:treeId/calendar.ics` | consumed by external calendar clients; `CalendarFeedPanel` only builds the URL |
| `GET /trees/:treeId/stats/citation-coverage` | no adapter method and no UI caller |
| `GET /trees/:treeId/stats/births-by-century` | no adapter method and no UI caller |
| `GET /trees/:treeId/stats/deaths-by-century` | no adapter method and no UI caller |
| `GET /trees/:treeId/stats/weddings-by-century` | no adapter method and no UI caller |
| `GET /trees/:treeId/stats/divorces-by-century` | no adapter method and no UI caller |
| `GET /trees/:treeId/stats/marriage-months` | no adapter method and no UI caller |
| `GET /trees/:treeId/stats/tree-health` | no adapter method and no UI caller |
| `GET /trees/:treeId/stats/children-per-family` | no adapter method and no UI caller |
| `GET /share/:token`, `GET /share/:token/og-image`, `GET /share/:token/preview` | public surfaces for visitors and crawlers, not the SPA |

### 26.2 Bare arrays and bare objects where siblings use envelopes

| Endpoint | Returns | Usual sibling shape |
|---|---|---|
| `GET /trees` | `TreeView[]` | `{ trees }` would match `{ accounts }`, `{ notifications }` |
| `GET /trees/:treeId/members` | `MemberView[]` | `{ members }` is used by `/membership` |
| `GET /trees/:treeId/relationships` | `RelationshipView[]` | `{ members }` style envelope |
| `GET /trees/:treeId/stats/birthdays/upcoming` | entry array | `{ coverage }`, `{ generationCount }` |
| `GET /trees/:treeId/stats/anniversaries/upcoming` | entry array | same |
| `GET /trees/:treeId/reminders/upcoming` | entry array | same |
| `GET /trees/:treeId/stats/living` | bare object | most stats are bare objects, so this is consistent within stats but not with CRUD |
| `GET /members/:id/photo` | raw bytes | JSON elsewhere |
| `GET /trees/:treeId/calendar.ics` | `text/calendar` | JSON elsewhere |
| `GET /trees/:treeId/export/json` / `export/photos` | file bodies | JSON elsewhere |

### 26.3 Interface-only or inconsistent surfaces

- **`Citation upserts` are import-plumbing**: they exist for `applyImportPlan` and are documented as such in the code; there is no user-facing editor.
- **Erasure/withdrawal error codes are lowercase** (`not_found`, `forbidden`, `invalid_body`, `internal`) and the erasure body repeats the numeric status (`{ status: 201, request }`), unlike every other route.
- **`GET /members/:memberId/consent/self/events`** returns raw ledger rows, while `.../consent/self` returns the replayed `{ records, granted }` shape.
- **Consent POST has two success statuses**: `201` for a real write, `200` for an idempotent no-op revoke. Clients must not assume 201.
- **`PUT /trees/:id` has no body validation** and no explicit 400 path; invalid types surface as a 500 `TREE_ERROR` from Prisma.
- **`GET /admin/events` is capped at 50 rows** with no cursor, unlike `/activity-feed`.
- **`PUT /trees/:treeId/privacy-settings` is the only 422 that carries `errors: string[]`**; every other 422 carries only `code`/`message`.
- **`GET /members/:memberId/erasure` answers 404 for "no request yet"**, which the adapter maps to `status: 'none'`; a caller using plain HTTP sees an error status for a normal state.
- **Merge approval expiry is checked lazily**: an expired row is only flipped to `EXPIRED` when someone tries to decide it; there is no sweep scheduler.
- **`GET /trees/:treeId/stats/tree-health` mixes 400 and 404**: a missing `rootId` is 400, a `rootId` not in the tree is 404.

---

## 27. Verification summary

| Check | Result |
|---|---|
| Endpoints documented | **105** METHOD+PATH rows |
| `grep -cE "^app\.(get\|post\|put\|patch\|delete)\(" server/index.ts` | **97** registration statements |
| Indented registration inside a loop | **1** statement (`server/index.ts:2497`) registering **2** paths |
| Routes added by consent adapters | **6** (3 erasure + 3 withdrawal) |
| Reconciliation | 97 + 2 + 6 = **105** |
| Endpoints without a `RestAdapter` method | **25** (listed in 26.1) |
| Bare-array/bare-object endpoints | **11** (listed in 26.2, 10 rows) |

Adapters in `src/lib/adapters/rest.adapter.ts` cover the remaining 80 rows, by domain: auth 4/4, admin & accounts 5/6 (all but `GET /admin/events`), notifications 3/3, activity 1/1, digest 2/3 (no `POST /admin/digest/send`), invitations 4/4, change review 5/5, trees 5/5, tree membership 3/3, members 14/14, relationships 3/3, comments 3/3, statistics 6/16, calendar 2/4 (token rotate/revoke only), privacy settings 2/2, consent 6/7 (no audit-export), erasure 3/3, share management 3/6 (public surfaces excluded), GEDCOM 3/3, and citation upserts 3/3.

Schedulers running inside the server process (no HTTP surface of their own): erasure purge (every 60 min), consent notification (every 60 min), digest (hourly, only with `SMTP_URL`), ICS token rotation (hourly check, rotate >90 days), backup (`BACKUP_INTERVAL_HOURS`, default 24).
