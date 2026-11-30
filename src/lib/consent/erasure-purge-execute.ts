/**
 * Executor module for erasure purge phase II (STG v122-ii).
 * Executes redaction of a FamilyMember subject's personal data (PII) based on the plan
 * and the erasure state replayed from the ledger, including audit event
 * recording, and is idempotent (a second purge on the same state changes nothing).
 * Free of em dashes, per the Anti-AI standard.
 */

import {
  erasureStateFromEvents,
  mapErasureError,
  type ErasureEventRow,
  type MappedErasureError,
} from './erasure-wiring';
import {
  buildErasurePurgePlan,
  applyErasurePurgePlan,
  isErasurePurgeDue,
  assertErasurePurgeAllowed,
  ERASURE_PURGE_FIELDS,
  type ErasurePurgePlan,
} from './erasure-purge-plan';
import { ErasureError } from './erasure';

/**
 * Purge audit event types. Deliberately SEPARATE from the ledger replay types:
 * erasure.purged rows must not enter erasureStateFromEvents because the
 * state is already COMPLETED, replaying complete again would be rejected and would break
 * the idempotency of the second purge run.
 */
export type ErasurePurgeAuditType = 'erasure.requested' | 'erasure.completed' | 'erasure.cancelled' | 'erasure.purged';

/** Purge audit event row to be written to the ledger. */
export interface ErasurePurgeAuditRow {
  type: ErasurePurgeAuditType;
  payloadJson: string;
}

export interface MemberPurgeableData {
  id: string;
  email?: string | null;
  phone?: string | null;
  photoUrl?: string | null;
  currentLocation?: string | null;
  notes?: string | null;
  [key: string]: unknown;
}

export interface ErasurePurgeExecuteDeps {
  listEvents(memberId: string): Promise<ErasureEventRow[]>;
  getMember(memberId: string): Promise<MemberPurgeableData | null>;
  updateMember(memberId: string, updated: MemberPurgeableData): Promise<void>;
  appendEvent(row: ErasurePurgeAuditRow): Promise<void>;
  nowIso(): string;
}

export interface ErasurePurgeExecuteResult {
  success: boolean;
  purged: boolean;
  plan?: ErasurePurgePlan;
  message?: string;
  error?: MappedErasureError;
}

/**
 * Execute the purge for a given member.
 * Reads the ledger events, builds the state, checks the COMPLETED status and due date,
 * builds the plan, applies it to the member data, records the audit event, and
 * guarantees idempotency (when all PII fields are already null and the status is COMPLETED,
 * the purge is treated as done and no event or data is rewritten).
 */
export async function executeErasurePurge(
  memberId: string,
  deps: ErasurePurgeExecuteDeps,
): Promise<ErasurePurgeExecuteResult> {
  try {
    if (!memberId || memberId.trim().length === 0) {
      throw new Error('memberId is required');
    }

    const rows = await deps.listEvents(memberId);
    const state = erasureStateFromEvents(rows);

    if (!state) {
      throw new ErasureError('purge rejected: no erasure request exists for this member');
    }

    if (state.status !== 'COMPLETED') {
      throw new ErasureError(`purge rejected: the erasure request status is ${state.status}`);
    }

    if (!state.completedAt || !state.dueAt) {
      throw new Error('completedAt and dueAt are required for COMPLETED status');
    }

    assertErasurePurgeAllowed({
      requestedAt: state.requestedAt,
      completedAt: state.completedAt,
      dueAt: state.dueAt,
    });

    const now = deps.nowIso();
    const due = isErasurePurgeDue(state.dueAt, now);
    if (!due) {
      return {
        success: true,
        purged: false,
        message: 'purge deadline has not been reached',
      };
    }

    const member = await deps.getMember(memberId);
    if (!member) {
      throw new Error(`member with id ${memberId} not found`);
    }

    const alreadyPurged = ERASURE_PURGE_FIELDS.every(
      (field) => member[field] === null || member[field] === undefined,
    );

    const plan = buildErasurePurgePlan({
      memberId: state.memberId,
      completedAt: state.completedAt,
      dueAt: state.dueAt,
    });

    if (alreadyPurged) {
      return {
        success: true,
        purged: false,
        plan,
        message: 'member data was already purged before (idempotent)',
      };
    }

    const updatedMember = applyErasurePurgePlan(member, plan);
    await deps.updateMember(memberId, updatedMember);

    const auditPayload = JSON.stringify({
      memberId,
      purgedAt: now,
      fields: plan.fields,
    });

    await deps.appendEvent({
      type: 'erasure.purged',
      payloadJson: auditPayload,
    });

    return {
      success: true,
      purged: true,
      plan,
      message: 'PII purge executed successfully',
    };
  } catch (err) {
    return {
      success: false,
      purged: false,
      error: mapErasureError(err),
    };
  }
}
