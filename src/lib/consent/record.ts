/**
 * Pure consent record module (S-06a).
 * Append-only member consent ledger, with no external imports.
 */

export type ConsentAction = 'grant' | 'revoke' | 'regrant';

export interface ConsentRecord {
  id: string;
  memberId: string;
  action: ConsentAction;
  scope: string;
  note?: string;
  at: string; // ISO 8601
}

export interface ConsentState {
  records: ConsentRecord[];
  granted: boolean;
}

/**
 * Domain error for illegal ledger transitions (S-06e). Thrown by applyRecord
 * when a record violates the transition rules or the timestamp ordering. The
 * endpoint maps it to 409 CONSENT_INVALID_TRANSITION; separating it from a plain
 * Error lets input validation and infrastructure failures map
 * to distinct response codes without guessing from the message text.
 */
export class ConsentLedgerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConsentLedgerError';
  }
}

const NOTE_MAX_LENGTH = 280;
const VALID_ACTIONS: readonly ConsentAction[] = ['grant', 'revoke', 'regrant'];

function generateId(): string {
  return `rec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Create a new consent record.
 * Validation here: note is at most 280 characters, the action must be known,
 * and `at` must be parseable as ISO 8601.
 */
export function createRecord(
  memberId: string,
  action: ConsentAction,
  scope: string,
  at: string,
  note?: string,
  id?: string,
): ConsentRecord {
  if (!memberId || memberId.trim().length === 0) {
    throw new Error('memberId is required');
  }
  if (!scope || scope.trim().length === 0) {
    throw new Error('scope is required');
  }
  if (!VALID_ACTIONS.includes(action)) {
    throw new Error(`unknown action: ${String(action)}`);
  }
  if (Number.isNaN(Date.parse(at))) {
    throw new Error(`at is not a valid ISO 8601 timestamp: ${String(at)}`);
  }
  if (note !== undefined && note.length > NOTE_MAX_LENGTH) {
    throw new Error(
      `note exceeds the limit: ${note.length} characters, maximum ${NOTE_MAX_LENGTH}`,
    );
  }

  const record: ConsentRecord = {
    id: id ?? generateId(),
    memberId,
    action,
    scope,
    at,
  };
  if (note !== undefined) {
    record.note = note;
  }
  return record;
}

/**
 * Apply a record to the state (append-only, immutable).
 * Validation:
 * - revoke is rejected when no active grant has been recorded yet
 * - regrant is only allowed when the previous state was revoked
 * - the record timestamp must be greater than the last record of the same member (monotonic)
 */
export function applyRecord(state: ConsentState, record: ConsentRecord): ConsentState {
  if (record.action === 'revoke' && !state.granted) {
    throw new ConsentLedgerError(
      `revoke rejected: no grant recorded yet for member ${record.memberId}`,
    );
  }

  if (record.action === 'regrant') {
    const hasHistory = state.records.some((r) => r.memberId === record.memberId);
    if (state.granted || !hasHistory) {
      throw new ConsentLedgerError(
        `regrant rejected: member ${record.memberId} is not in the revoked state`,
      );
    }
  }

  const lastForSameMember = [...state.records]
    .reverse()
    .find((r) => r.memberId === record.memberId);

  if (lastForSameMember) {
    const lastMs = Date.parse(lastForSameMember.at);
    const nextMs = Date.parse(record.at);
    if (Number.isNaN(lastMs) || Number.isNaN(nextMs) || nextMs <= lastMs) {
      throw new ConsentLedgerError(
        `timestamp is not monotonic: new record (${record.at}) must be newer than the last record for member ${record.memberId} (${lastForSameMember.at})`,
      );
    }
  }

  const granted = record.action !== 'revoke';
  return {
    records: [...state.records, record],
    granted,
  };
}

export function initState(): ConsentState {
  return { records: [], granted: false };
}
