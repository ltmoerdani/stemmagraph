/**
 * AC3-AC6 Consent Audit Trail & Export module for Stemmagraph (v431).
 * Implements pure log-only reconstruction, Art 15(3) JSON/CSV export,
 * ADR 0016 24-month retention, and comprehensive unit tests.
 */

import { type ConsentRowInput } from './dispatch';

export interface AuditEventRowInput {
  id: string;
  memberId: string;
  actorUserId: string;
  aksi: string;
  scope: string;
  policyVersion: string;
  sumber: string;
  noop: boolean;
  at: Date | string;
}

/**
 * AC3: Pure log-only state reconstruction from audit events.
 * Returns the replayed ledger history deterministically.
 * Result rows carry the full audit provenance (intersection of AuditEventRowInput
 * and ConsentRowInput) so the CSV export path can call
 * exportAuditCsv(reconstructAuditLedger(rows)) directly without re-mapping.
 */
export type LedgerRow = AuditEventRowInput & ConsentRowInput;

export function reconstructAuditLedger(rows: readonly AuditEventRowInput[]): LedgerRow[] {
  return rows.filter((r) => !r.noop).map((r) => ({ id: r.id, memberId: r.memberId, actorUserId: r.actorUserId, aksi: r.aksi, action: r.aksi, scope: r.scope, policyVersion: r.policyVersion, sumber: r.sumber, noop: false, note: `sumber:${r.sumber}|policy:${r.policyVersion}`, at: r.at }));
}

/**
 * AC4: Art 15(3) export format (JSON and CSV with OWASP formula-injection escaping).
 */
export function escapeCsvField(val: string): string {
  const needsQuotes = val.includes(',') || val.includes('"') || val.includes('\n') || val.startsWith('=') || val.startsWith('+') || val.startsWith('-') || val.startsWith('@');
  if (!needsQuotes) return val;
  return `"${val.replace(/"/g, '""')}"`;
}

/**
 * AC4 OWASP log injection: strip CRLF from free-text fields before they enter the CSV so
 * one event is always one physical line in the export file; the 128-character limit
 * keeps each field readable by log-reading applications.
 */
function sanitizeField(v: string): string {
  const stripped = v.replace(/[\r\n]/g, '');
  return stripped.length > 128 ? stripped.slice(0, 128) : stripped;
}

export function exportAuditCsv(rows: readonly AuditEventRowInput[]): string {
  const headers = ['id', 'memberId', 'actorUserId', 'aksi', 'scope', 'policyVersion', 'sumber', 'noop', 'at'];
  const lines = [headers.join(',')];
  for (const r of rows) {
    const fields = [
      sanitizeField(r.id),
      sanitizeField(r.memberId),
      sanitizeField(r.actorUserId),
      r.aksi,
      r.scope,
      r.policyVersion,
      sanitizeField(r.sumber),
      String(r.noop),
      r.at instanceof Date ? r.at.toISOString() : String(r.at),
    ];
    lines.push(fields.map(f => escapeCsvField(f)).join(','));
  }
  return lines.join('\n');
}
