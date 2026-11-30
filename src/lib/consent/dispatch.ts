/**
 * Pure consent dispatch module (S-06b-B).
 * Consent endpoint decision logic: body parsing, action to target
 * privacyStatus mapping, and ledger replay via the pure reducer (applyRecord).
 * No external imports besides other consent modules.
 */

import {
  applyRecord,
  createRecord,
  initState,
  type ConsentAction,
  type ConsentRecord,
  type ConsentState,
} from './record';

export interface ConsentBodyInput {
  action?: unknown;
  scope?: unknown;
  note?: unknown;
}

export type ConsentParseResult =
  | { ok: true; action: ConsentAction; scope: string; note?: string }
  | { ok: false; code: string; message: string };

const VALID_ACTIONS: readonly ConsentAction[] = ['grant', 'revoke', 'regrant'];

/**
 * Parse the POST /members/:memberId/consent body.
 * action must be one of grant/revoke/regrant, scope must be non-empty,
 * note is optional (its length limit is validated by createRecord).
 */
export function parseConsentBody(input: ConsentBodyInput): ConsentParseResult {
  const action = input.action;
  if (typeof action !== 'string' || !VALID_ACTIONS.includes(action as ConsentAction)) {
    return {
      ok: false,
      code: 'CONSENT_ACTION_INVALID',
      message: `action must be one of: ${VALID_ACTIONS.join(', ')}`,
    };
  }
  const scope = input.scope;
  if (typeof scope !== 'string' || scope.trim().length === 0) {
    return { ok: false, code: 'CONSENT_SCOPE_REQUIRED', message: 'scope is required' };
  }
  if (input.note !== undefined && typeof input.note !== 'string') {
    return { ok: false, code: 'CONSENT_NOTE_INVALID', message: 'note must be a string' };
  }
  const note = input.note as string | undefined;
  return note === undefined
    ? { ok: true, action: action as ConsentAction, scope }
    : { ok: true, action: action as ConsentAction, scope, note };
}

/**
 * Target FamilyMember privacyStatus per action:
 * grant and regrant make the member shared, revoke makes it private.
 */
export function targetPrivacyStatus(action: ConsentAction): 'shared' | 'private' {
  return action === 'revoke' ? 'private' : 'shared';
}

/**
 * v424 phase 2a (ADR 0015): idempotent no-op revoke detection.
 * When a revoke action arrives for a state that has NO active grant
 * (no grant at all yet OR already revoked before), the server
 * adapter MUST NOT map ConsentLedgerError to 409. Withdrawing
 * consent is as easy as giving it (GDPR Art 7) and semantically
 * idempotent (RFC 9110 9.2.2): revoking again over the same state must yield
 * a semantically identical response. This function is pure: it only reads state, never
 * throws, and never mutates.
 */
export function isIdempotentNoOpRevoke(action: ConsentAction, state: ConsentState): boolean {
  return action === 'revoke' && !state.granted;
}

/** ConsentRecord row shape from the database (chronological ascending). */
export interface ConsentRowInput {
  id: string;
  memberId: string;
  action: string;
  scope: string;
  note: string | null;
  at: Date | string;
}

/**
 * Replay consent ledger rows from the database into a ConsentState
 * using the pure reducer initState + createRecord + applyRecord.
 * A corrupt ledger (illegal transition) throws an Error and the endpoint replies 409.
 */
export function replayConsentState(rows: readonly ConsentRowInput[]): ConsentState {
  let state = initState();
  for (const row of rows) {
    state = applyRecord(state, toRecord(row));
  }
  return state;
}

function toRecord(row: ConsentRowInput): ConsentRecord {
  return createRecord(
    row.memberId,
    row.action as ConsentAction,
    row.scope,
    row.at instanceof Date ? row.at.toISOString() : row.at,
    row.note ?? undefined,
    row.id,
  );
}
