/**
 * Pure erasure notification wiring module (GOAL v421, SLICE 1).
 * Translates one erasure event into notification drafts per family tree
 * owner: the actor is not notified about their own action, and every other owner
 * receives one ERASURE_OWNER_NOTICE draft with a JSON payload containing
 * memberId, action, eventType, and evidence.
 * No IO: no database, no HTTP, no server imports, consistent
 * with the consent-wiring.ts style. The endpoint layer only needs to inject a
 * createNotifications sink so the full flow can be tested without a server.
 */

/** Erasure notification action announced to owners. */
export type ErasureNotifyAction = 'requested' | 'cancelled' | 'purged';

/** Notification payload content; the four contract keys owners receive. */
export interface ErasureOwnerNoticePayload {
  /** The member whose data is the subject of the erasure. */
  memberId: string;
  /** The action being announced. */
  action: ErasureNotifyAction;
  /** The originating ledger event type, preserved as-is. */
  eventType: string;
  /** Evidence description or audit reference completing the notification. */
  evidence: string;
}

/** Draft shape handed to the persistence layer; id, readAt, and createdAt belong to the store. */
export interface ErasureOwnerNoticeDraft {
  userId: string;
  type: 'ERASURE_OWNER_NOTICE';
  payloadJson: string;
}

/** Projection input: erasure event facts plus the tree owner audience. */
export interface ErasureNotificationInput {
  /** The member whose data is the subject of the erasure. */
  memberId: string;
  /** The action being announced. */
  action: ErasureNotifyAction;
  /** The originating ledger event type, preserved as-is in the payload. */
  eventType: string;
  /** Evidence description or audit reference completing the notification. */
  evidence: string;
  /** The account that recorded the event; it receives no notification. */
  actorUserId: string;
  /** Notification audience: owners of the tree where the member is registered. */
  treeOwners: readonly { id: string }[];
}

/**
 * Minimal contract of the notification storage layer. The server binds it
 * to the Notification table; tests bind it to a spy. This separation is what
 * lets the full flow run without a live server.
 */
export interface ErasureNotificationSink {
  createNotifications(drafts: readonly ErasureOwnerNoticeDraft[]): Promise<unknown>;
}

/**
 * Map an erasure ledger event type to a notification action. Only
 * erasure.requested and erasure.cancelled are mapped explicitly;
 * all other types, including erasure.completed and erasure.purged,
 * fall back to purged because that is the last news owners need to hear:
 * the member's data has been removed from the tree.
 */
export function erasureNotifyActionFromEvent(eventType: string): ErasureNotifyAction {
  if (eventType === 'erasure.requested') return 'requested';
  if (eventType === 'erasure.cancelled') return 'cancelled';
  return 'purged';
}

/**
 * Pure projection of one erasure event into a list of notification drafts,
 * one per owner other than the actor. The actor is deliberately excluded
 * because they already know the action they just recorded, similar to the consent
 * and change-review fan-out. payloadJson is serialized once so that
 * all owners receive identical facts and the projection cannot
 * drift from the event recorded in the ledger. Strict payload
 * validation remains the job of the endpoint and ledger layers.
 */
export function projectErasureNotifications(input: ErasureNotificationInput): ErasureOwnerNoticeDraft[] {
  const payload: ErasureOwnerNoticePayload = {
    memberId: input.memberId,
    action: input.action,
    eventType: input.eventType,
    evidence: input.evidence,
  };
  const payloadJson = JSON.stringify(payload);
  return input.treeOwners
    .filter((owner) => owner.id !== input.actorUserId)
    .map((owner) => ({ userId: owner.id, type: 'ERASURE_OWNER_NOTICE', payloadJson }));
}
