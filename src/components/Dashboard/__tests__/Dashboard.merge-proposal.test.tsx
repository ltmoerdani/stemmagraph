/**
 * @vitest-environment jsdom
 *
 * GOAL v149-ii: wiring dedup ACCEPT to buildMergeProposal in the Dashboard.
 * The store mock pattern follows Dashboard.dedup.test.tsx (v148-ii). DedupReviewMount
 * is mocked as an onDecision trigger so the pairId-without-'::'-separator case
 * can be tested directly on the Dashboard handler. The builder uses the real
 * version (wrapped in a spy) so the merge_person payload is verified end to end.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import type { FamilyMember } from '../../../types/family';
import { Dashboard } from '../Dashboard';
import {
  MERGE_PROPOSAL_TYPE,
  buildMergeProposal,
  type MergeProposalPayload,
} from '../../../lib/genealogy/build-merge-proposal';

const { PAIR_AB, PAIR_PLAIN, mockMembers } = vi.hoisted(() => ({
  PAIR_AB: 'member-a::member-b',
  PAIR_PLAIN: 'pair-tanpa-separator',
  mockMembers: { list: [] as FamilyMember[] },
}));

vi.mock('../../../store/authStore', () => ({
  useAuthStore: (selector?: (s: unknown) => unknown) => {
    const state = {
      user: { name: 'Test User', email: 'test@example.com', avatar: null },
    };
    return selector ? selector(state) : state;
  },
}));

vi.mock('../../../store/dashboardStore', () => ({
  useDashboardStore: (selector?: (s: unknown) => unknown) => {
    const state = { familyTrees: [], viewMode: 'card', setViewMode: vi.fn() };
    return selector ? selector(state) : state;
  },
}));

vi.mock('../../../store/familyStore', () => ({
  useFamilyStore: (selector: (s: unknown) => unknown) =>
    selector({ members: mockMembers.list }),
}));

vi.mock('../../../utils/routing', () => ({ navigate: vi.fn() }));

vi.mock('../../../lib/i18n', () => ({ formatDate: () => '' }));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => (key === 'dedupReview.open' ? 'Cek Duplikat' : key),
    i18n: { language: 'id' },
  }),
}));

vi.mock('../../FamilyTree/DedupReviewMount', () => ({
  DedupReviewMount: ({
    onDecision,
  }: {
    onDecision: (pairId: string, decision: 'ACCEPT' | 'REJECT' | 'SKIP') => void;
  }) => (
    <div>
      <button type="button" data-testid={`dedup-accept-${PAIR_AB}`} onClick={() => onDecision(PAIR_AB, 'ACCEPT')} />
      <button type="button" data-testid={`dedup-reject-${PAIR_AB}`} onClick={() => onDecision(PAIR_AB, 'REJECT')} />
      <button type="button" data-testid={`dedup-skip-${PAIR_AB}`} onClick={() => onDecision(PAIR_AB, 'SKIP')} />
      <button type="button" data-testid={`dedup-accept-${PAIR_PLAIN}`} onClick={() => onDecision(PAIR_PLAIN, 'ACCEPT')} />
    </div>
  ),
}));

vi.mock('../../../lib/genealogy/build-merge-proposal', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../lib/genealogy/build-merge-proposal')>();
  return { ...actual, buildMergeProposal: vi.fn(actual.buildMergeProposal) };
});

const builderSpy = vi.mocked(buildMergeProposal);

// The dedup panel only mounts after the trigger button is clicked (v148-ii pattern).
function mountWithPanel(): void {
  render(<Dashboard />);
  fireEvent.click(screen.getByRole('button', { name: 'Cek Duplikat' }));
}

function lastLog(infoSpy: ReturnType<typeof vi.spyOn>): Record<string, unknown> {
  const raw = infoSpy.mock.calls.at(-1)?.[0];
  return JSON.parse(String(raw)) as Record<string, unknown>;
}

beforeEach(() => {
  mockMembers.list = [];
  builderSpy.mockClear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Dashboard merge proposal wiring (v149-ii)', () => {
  it('case 1: ACCEPT builds the merge_person payload, survivor idA duplicate idB', () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    mountWithPanel();
    fireEvent.click(screen.getByTestId(`dedup-accept-${PAIR_AB}`));
    expect(builderSpy).toHaveBeenCalledTimes(1);
    const payload = lastLog(infoSpy).payload as MergeProposalPayload;
    expect(payload.type).toBe(MERGE_PROPOSAL_TYPE);
    expect(payload.targetType).toBe('member');
    expect(payload.targetId).toBe('member-a');
    expect(payload.fields.survivorId).toBe('member-a');
    expect(payload.fields.duplicateId).toBe('member-b');
  });

  it('case 2: REJECT does not call the builder and keeps the old log', () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    mountWithPanel();
    fireEvent.click(screen.getByTestId(`dedup-reject-${PAIR_AB}`));
    expect(builderSpy).not.toHaveBeenCalled();
    const log = lastLog(infoSpy);
    expect(log.event).toBe('dedup-decision');
    expect(log.decision).toBe('REJECT');
    expect(log.payload).toBeUndefined();
  });

  it('case 3: SKIP does not call the builder and keeps the old log', () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    mountWithPanel();
    fireEvent.click(screen.getByTestId(`dedup-skip-${PAIR_AB}`));
    expect(builderSpy).not.toHaveBeenCalled();
    const log = lastLog(infoSpy);
    expect(log.decision).toBe('SKIP');
    expect(log.payload).toBeUndefined();
  });

  it('case 4: ACCEPT with a pairId without :: falls back to the old log without throwing', () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    mountWithPanel();
    expect(() => fireEvent.click(screen.getByTestId(`dedup-accept-${PAIR_PLAIN}`))).not.toThrow();
    expect(builderSpy).not.toHaveBeenCalled();
    const log = lastLog(infoSpy);
    expect(log.pairId).toBe(PAIR_PLAIN);
    expect(log.decision).toBe('ACCEPT');
    expect(log.payload).toBeUndefined();
  });

  it('case 5: the default resourcePlan contains 1 birth and 1 unique relationship', () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    mountWithPanel();
    fireEvent.click(screen.getByTestId(`dedup-accept-${PAIR_AB}`));
    const payload = lastLog(infoSpy).payload as MergeProposalPayload;
    const plan = payload.fields.resourcePlan;
    expect(Object.keys(plan)).toEqual(['birth', 'relationship']);
    expect(plan.birth.constraint).toBe('KEEP_SINGLE_BIRTH');
    expect(plan.relationship.constraint).toBe('MERGE_UNIQUE_RELATIONSHIPS');
    expect(plan.birth.source).toBe('duplicate');
    expect(plan.birth.target).toBe('survivor');
    expect(plan.relationship.source).toBe('duplicate');
    expect(plan.relationship.target).toBe('survivor');
  });

  it('case 6: decisions are carried into the payload per the reviewer decision', () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    mountWithPanel();
    fireEvent.click(screen.getByTestId(`dedup-accept-${PAIR_AB}`));
    const payload = lastLog(infoSpy).payload as MergeProposalPayload;
    expect(payload.decisions).toHaveLength(1);
    expect(payload.decisions[0].pairId).toBe(PAIR_AB);
    expect(payload.decisions[0].decision).toBe('ACCEPT');
    // v149-i contract: applyReviewerDecision only carries pairId and decision,
    // decidedAt does not enter the payload (the time trail lives in the wiring log, not the pure payload).
    expect(payload.decisions[0]).toEqual({ pairId: PAIR_AB, decision: 'ACCEPT' });
  });

  it('case 7: determinism, two calls with the same input produce the same payload', () => {
    vi.useFakeTimers({ now: new Date('2026-09-23T01:02:03.000Z') });
    vi.spyOn(console, 'info').mockImplementation(() => {});
    mountWithPanel();
    fireEvent.click(screen.getByTestId(`dedup-accept-${PAIR_AB}`));
    fireEvent.click(screen.getByTestId(`dedup-accept-${PAIR_AB}`));
    const calls = vi.mocked(console.info).mock.calls;
    expect(calls).toHaveLength(2);
    const first = JSON.parse(String(calls[0][0])).payload as MergeProposalPayload;
    const second = JSON.parse(String(calls[1][0])).payload as MergeProposalPayload;
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });

  it('case 8: the merge_person payload goes to console.info as one-line JSON', () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    mountWithPanel();
    fireEvent.click(screen.getByTestId(`dedup-accept-${PAIR_AB}`));
    expect(infoSpy).toHaveBeenCalledTimes(1);
    const raw = String(infoSpy.mock.calls[0][0]);
    expect(raw).not.toContain('\n');
    const log = JSON.parse(raw);
    expect(log.event).toBe('dedup-decision');
    expect(log.pairId).toBe(PAIR_AB);
    expect(log.payload.type).toBe(MERGE_PROPOSAL_TYPE);
  });
});
