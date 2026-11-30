import { describe, expect, it } from 'vitest';
import {
  erasureNotifyActionFromEvent,
  projectErasureNotifications,
  type ErasureNotificationSink,
} from './erasure-notification-wiring';

/**
 * Tests for the erasure notification wiring, GOAL v421 SLICE 1. No server and
 * no database: the projection runs as a pure function and the sink
 * is only a type contract, exactly the division of duties required.
 */

const OWNERS = [{ id: 'owner-1' }, { id: 'owner-2' }, { id: 'owner-3' }];

const BASE_INPUT = {
  memberId: 'm1',
  action: 'requested' as const,
  eventType: 'erasure.requested',
  evidence: 'req_1',
  actorUserId: 'owner-1',
  treeOwners: OWNERS,
};

describe('projectErasureNotifications (pure projection)', () => {
  it('happy path: one draft per owner, the actor excluded', () => {
    const drafts = projectErasureNotifications(BASE_INPUT);
    expect(drafts).toHaveLength(2);
    expect(drafts.map((d) => d.userId)).toEqual(['owner-2', 'owner-3']);
    expect(drafts.every((d) => d.userId !== BASE_INPUT.actorUserId)).toBe(true);
    for (const draft of drafts) {
      expect(draft.type).toBe('ERASURE_OWNER_NOTICE');
    }
  });

  it('payloadJson contains memberId, action, eventType, and evidence', () => {
    const [draft] = projectErasureNotifications(BASE_INPUT);
    expect(draft).toBeDefined();
    const payload = JSON.parse(draft.payloadJson) as Record<string, unknown>;
    expect(payload).toEqual({
      memberId: 'm1',
      action: 'requested',
      eventType: 'erasure.requested',
      evidence: 'req_1',
    });
  });

  it('all owners receive an identical payloadJson', () => {
    const drafts = projectErasureNotifications(BASE_INPUT);
    const payloadJsons = new Set(drafts.map((d) => d.payloadJson));
    expect(payloadJsons.size).toBe(1);
  });

  it('an empty audience yields an empty draft list without throwing', () => {
    const drafts = projectErasureNotifications({ ...BASE_INPUT, treeOwners: [] });
    expect(drafts).toEqual([]);
  });

  it('an audience containing only the actor also yields an empty list', () => {
    const drafts = projectErasureNotifications({
      ...BASE_INPUT,
      treeOwners: [{ id: 'owner-1' }],
    });
    expect(drafts).toEqual([]);
  });
});

describe('erasureNotifyActionFromEvent (eventType mapping)', () => {
  it('erasure.requested maps to requested', () => {
    expect(erasureNotifyActionFromEvent('erasure.requested')).toBe('requested');
  });

  it('erasure.cancelled maps to cancelled', () => {
    expect(erasureNotifyActionFromEvent('erasure.cancelled')).toBe('cancelled');
  });

  it('other types fall back to purged, including erasure.completed and erasure.purged', () => {
    expect(erasureNotifyActionFromEvent('erasure.completed')).toBe('purged');
    expect(erasureNotifyActionFromEvent('erasure.purged')).toBe('purged');
    expect(erasureNotifyActionFromEvent('type.unknown')).toBe('purged');
  });

  it('the purged mapping is carried intact into the draft payload', () => {
    const drafts = projectErasureNotifications({
      ...BASE_INPUT,
      action: 'purged',
      eventType: 'erasure.purged',
      evidence: 'purge_1',
    });
    const payload = JSON.parse(drafts[0].payloadJson) as Record<string, unknown>;
    expect(payload.action).toBe('purged');
    expect(payload.eventType).toBe('erasure.purged');
    expect(payload.evidence).toBe('purge_1');
  });
});

describe('ErasureNotificationSink (minimal sink contract)', () => {
  it('projection drafts are compatible with the createNotifications shape', async () => {
    const drafts = projectErasureNotifications(BASE_INPUT);
    const received: string[] = [];
    const sink: ErasureNotificationSink = {
      createNotifications: async (batch) => {
        received.push(...batch.map((d) => d.userId));
        return batch.length;
      },
    };
    await sink.createNotifications(drafts);
    expect(received).toEqual(['owner-2', 'owner-3']);
  });
});
