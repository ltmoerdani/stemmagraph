// Single write gate for the append-only event store (P2-2 AC-3).
//
// appendEvent below is the ONLY place in the codebase that inserts into
// the Event table: grep for "event.create" outside this file must return
// nothing. There is intentionally no update or delete helper, and no
// endpoint exposes either operation: the store is append-only. Payloads
// pass the pure validator in src/lib/events before they reach the store,
// so third-party contact data is refused at the gate.

import type { Event } from '../generated/prisma/client';
import { prisma } from './db';
import {
  isEventType,
  serializeEventPayload,
  validateEventPayload,
  type EventPayload,
  type EventType,
} from '../src/lib/events';

// v431 Consent Phase 2c: vocabulary for the consent audit trail. Kept next
// to the gate so the table contract and its only writer live in one file.
export const CONSENT_AUDIT_ACTIONS = ['grant', 'revoke', 'regrant', 'scope_change'] as const;
export type ConsentAuditAction = (typeof CONSENT_AUDIT_ACTIONS)[number];

export const CONSENT_AUDIT_SOURCES = ['ui', 'api'] as const;
export type ConsentAuditSource = (typeof CONSENT_AUDIT_SOURCES)[number];

/**
 * v431 AC2: version of the consent policy in force when this wiring was
 * created. The value is bumped when the product consent policy text
 * changes, so every audit row can be linked to the policy document that
 * shaped that decision. The constant lives in one place near the gate so
 * vocabulary, validation, and policy version are read from a single file.
 */
export const CONSENT_AUDIT_POLICY_VERSION = '1';

/** Input for one consent decision recorded to the audit trail. */
export interface ConsentAuditEventInput {
  memberId: string;
  actorUserId: string;
  aksi: ConsentAuditAction;
  scope: string;
  policyVersion: string;
  sumber: ConsentAuditSource;
  /** True only for a revoke with no ledger effect (no-op, ADR 0015). */
  noop?: boolean;
  /** Decision time; the server uses now() when it is not provided. */
  at?: Date;
}

function isConsentAuditAction(value: string): value is ConsentAuditAction {
  return (CONSENT_AUDIT_ACTIONS as readonly string[]).includes(value);
}

function isConsentAuditSource(value: string): value is ConsentAuditSource {
  return (CONSENT_AUDIT_SOURCES as readonly string[]).includes(value);
}

/**
 * v431 Consent Phase 2c: single write gate for the ConsentAuditEvent table
 * (exactly the appendEvent pattern above). This is the only insert into
 * that table: grep "consentAuditEvent.create" outside this file must return
 * nothing. Intentionally has NO update or delete helper and NO endpoint
 * exposing either: the audit trail is append-only, the effective consent
 * state is reconstructed from the log alone (reconstructEffectiveConsent,
 * src/lib/consent/audit.ts). A failure here must never cancel the core
 * consent operation: the caller (consent endpoint) catches the error and
 * continues the response (fire-and-forget, safeEmitConsentEvent pattern).
 */
export async function appendAuditEvent(input: ConsentAuditEventInput) {
  if (!input.memberId || input.memberId.trim().length === 0) {
    throw new Error('consent audit: memberId is required');
  }
  if (!input.actorUserId || input.actorUserId.trim().length === 0) {
    throw new Error('consent audit: actorUserId is required');
  }
  if (!isConsentAuditAction(input.aksi)) {
    throw new Error(`consent audit: unknown aksi: ${String(input.aksi)}`);
  }
  if (!input.scope || input.scope.trim().length === 0) {
    throw new Error('consent audit: scope is required');
  }
  if (!input.policyVersion || input.policyVersion.trim().length === 0) {
    throw new Error('consent audit: policyVersion is required');
  }
  if (!isConsentAuditSource(input.sumber)) {
    throw new Error(`consent audit: unknown sumber: ${String(input.sumber)}`);
  }
  return prisma.consentAuditEvent.create({
    data: {
      memberId: input.memberId,
      actorUserId: input.actorUserId,
      aksi: input.aksi,
      scope: input.scope,
      policyVersion: input.policyVersion,
      sumber: input.sumber,
      noop: input.noop ?? false,
      at: input.at ?? new Date(),
    },
  });
}

export async function appendEvent(
  type: EventType,
  actorUserId: string | null,
  familyTreeId: string | null,
  payload: EventPayload,
): Promise<Event> {
  if (!isEventType(type)) {
    throw new Error(`unknown event type: ${String(type)}`);
  }
  const validation = validateEventPayload(type, payload);
  if (!validation.ok) {
    throw new Error(validation.reason);
  }
  return prisma.event.create({
    data: {
      type,
      actorUserId,
      familyTreeId,
      payloadJson: serializeEventPayload(payload),
    },
  });
}
