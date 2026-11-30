/**
 * @vitest-environment jsdom
 *
 * SelfConsentPanel UI test (v409 AC4/AC5): the self member list renders,
 * the manage flow + a successful action calls postSelfConsent then refreshes the list,
 * server errors render inline verbatim, an empty scope is rejected locally, revoke
 * and regrant go through explicit confirmation with a Cancel path, the panel does not
 * render when the fetch fails or the list is empty or the adapter is null (mock).
 * Mock pattern from MergeApprovalsPanel.test.tsx.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import idCommon from '../../../lib/i18n/locales/id/common.json';
import type { ErasureMutationResult, ErasureStatusView } from '../../../lib/adapters';
import { SelfConsentPanel } from '../SelfConsentPanel';

const mocks = vi.hoisted(() => ({
  listSelfConsent: vi.fn(async () => ({ members: [] as Array<Record<string, unknown>> })),
  getSelfConsent: vi.fn(async () => ({ records: [], granted: false })),
  getSelfConsentEvents: vi.fn(async () => ({ records: [] as Array<Record<string, unknown>> })),
  postSelfConsent: vi.fn(async () => ({ record: { action: 'grant' }, granted: true, privacyStatus: 'shared' })),
  // Real DTO type: without it `requestedAt: null` would infer just null
  // so the string timestamp fixtures in the test would be rejected.
  getErasure: vi.fn(
    async (_memberId: string): Promise<ErasureStatusView> => ({ status: 'none', requestedAt: null, completedAt: null }),
  ),
  requestErasure: vi.fn(
    async (_memberId: string): Promise<ErasureMutationResult> => ({
      view: { status: 'pending', requestedAt: '2026-10-01', completedAt: null },
      statusCode: 201,
    }),
  ),
  cancelErasure: vi.fn(
    async (_memberId: string): Promise<ErasureMutationResult> => ({
      view: { status: 'none', requestedAt: null, completedAt: null },
      statusCode: 200,
    }),
  ),
}));

function ambilTeks(kamus: unknown, key: string): string {
  let node = kamus as Record<string, unknown> | string | undefined;
  for (const bagian of key.split('.')) {
    if (node === undefined || typeof node === 'string') return key;
    node = node[bagian] as Record<string, unknown> | string | undefined;
  }
  return typeof node === 'string' ? node : key;
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) => {
      let base = ambilTeks(idCommon, key);
      if (opts && typeof base === 'string') {
        for (const [k, v] of Object.entries(opts)) base = base.replace(`{{${k}}}`, String(v));
      }
      return base;
    },
    i18n: { language: 'id' },
  }),
}));

vi.mock('../../../lib/i18n', () => ({ formatDate: () => '2026-10-01' }));

vi.mock('../../../lib/adapters', () => ({
  getConsentSelfApi: () => state.apiNull === true ? null : ({
    listSelfConsent: mocks.listSelfConsent,
    getSelfConsent: mocks.getSelfConsent,
    getSelfConsentEvents: mocks.getSelfConsentEvents,
    postSelfConsent: mocks.postSelfConsent,
  }),
  getErasureApi: () => state.apiNull === true ? null : ({
    getErasure: mocks.getErasure,
    requestErasure: mocks.requestErasure,
    cancelErasure: mocks.cancelErasure,
  }),
}));

const ENTRY = {
  memberId: 'm-self',
  treeId: 'tree-1',
  treeName: 'Family Tree',
  granted: false,
  lastAction: null as string | null,
  lastAt: null as string | null,
};

const state = vi.hoisted(() => ({ apiNull: false }));

beforeEach(() => {
  vi.clearAllMocks();
  state.apiNull = false;
  mocks.listSelfConsent.mockResolvedValue({ members: [{ ...ENTRY }] });
  mocks.postSelfConsent.mockResolvedValue({ record: { action: 'grant' }, granted: true, privacyStatus: 'shared' });
});

afterEach(cleanup);

describe('SelfConsentPanel (v409)', () => {
  it('list renders: tree name, status, manage button', async () => {
    render(<SelfConsentPanel onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId('self-consent-title')).toBeTruthy());
    expect(screen.getByTestId('self-consent-tree-name').textContent).toBe('Family Tree');
    expect(screen.getByTestId(`self-consent-entry-${ENTRY.memberId}`)).toBeTruthy();
    expect(screen.getByTestId(`self-consent-manage-${ENTRY.memberId}`)).toBeTruthy();
    expect(mocks.listSelfConsent).toHaveBeenCalledTimes(1);
  });

  it('manage then successful grant: postSelfConsent is called with the scope and the list refreshes', async () => {
    render(<SelfConsentPanel onClose={() => undefined} />);
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-consent-manage-${ENTRY.memberId}`)));
    fireEvent.change(screen.getByTestId('self-consent-scope'), { target: { value: 'ekspor foto' } });
    fireEvent.change(screen.getByTestId('self-consent-note'), { target: { value: 'ok' } });
    fireEvent.click(screen.getByTestId(`self-consent-grant-${ENTRY.memberId}`));
    await waitFor(() => expect(mocks.postSelfConsent).toHaveBeenCalledWith('m-self', 'grant', 'ekspor foto', 'ok'));
    await waitFor(() => expect(mocks.listSelfConsent).toHaveBeenCalledTimes(2));
  });

  it('empty scope: rejected locally without calling the adapter', async () => {
    render(<SelfConsentPanel onClose={() => undefined} />);
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-consent-manage-${ENTRY.memberId}`)));
    fireEvent.click(screen.getByTestId(`self-consent-grant-${ENTRY.memberId}`));
    await waitFor(() => expect(screen.getByTestId('self-consent-error').textContent).toContain('Cakupan wajib'));
    expect(mocks.postSelfConsent).not.toHaveBeenCalled();
  });

  it('server error renders inline verbatim', async () => {
    mocks.postSelfConsent.mockRejectedValueOnce(new Error('CONSENT_INVALID_TRANSITION'));
    render(<SelfConsentPanel onClose={() => undefined} />);
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-consent-manage-${ENTRY.memberId}`)));
    fireEvent.change(screen.getByTestId('self-consent-scope'), { target: { value: 's' } });
    fireEvent.click(screen.getByTestId(`self-consent-grant-${ENTRY.memberId}`));
    await waitFor(() => expect(screen.getByTestId('self-consent-error').textContent).toBe('CONSENT_INVALID_TRANSITION'));
  });

  it('revoke through explicit confirmation: Cancel aborts, confirming calls the adapter', async () => {
    mocks.listSelfConsent.mockResolvedValue({ members: [{ ...ENTRY, granted: true }] });
    render(<SelfConsentPanel onClose={() => undefined} />);
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-consent-manage-${ENTRY.memberId}`)));
    fireEvent.change(screen.getByTestId('self-consent-scope'), { target: { value: 'ekspor foto' } });
    fireEvent.click(screen.getByTestId(`self-consent-revoke-${ENTRY.memberId}`));
    expect(screen.getByTestId(`self-consent-confirm-box-${ENTRY.memberId}`)).toBeTruthy();
    fireEvent.click(screen.getByTestId(`self-consent-cancel-${ENTRY.memberId}`));
    expect(screen.queryByTestId(`self-consent-confirm-box-${ENTRY.memberId}`)).toBeNull();
    expect(mocks.postSelfConsent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId(`self-consent-revoke-${ENTRY.memberId}`));
    fireEvent.click(screen.getByTestId(`self-consent-confirm-revoke-${ENTRY.memberId}`));
    await waitFor(() => expect(mocks.postSelfConsent).toHaveBeenCalledWith('m-self', 'revoke', expect.any(String), undefined));
  });

  it('regrant through explicit confirmation calls the adapter', async () => {
    mocks.listSelfConsent.mockResolvedValue({ members: [{ ...ENTRY, granted: false }] });
    render(<SelfConsentPanel onClose={() => undefined} />);
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-consent-manage-${ENTRY.memberId}`)));
    fireEvent.click(screen.getByTestId(`self-consent-regrant-${ENTRY.memberId}`));
    fireEvent.change(screen.getByTestId('self-consent-scope'), { target: { value: 'ekspor foto' } });
    fireEvent.click(screen.getByTestId(`self-consent-confirm-regrant-${ENTRY.memberId}`));
    await waitFor(() => expect(mocks.postSelfConsent).toHaveBeenCalledWith('m-self', 'regrant', expect.any(String), undefined));
  });

  it('fetch fails: the panel does not render', async () => {
    mocks.listSelfConsent.mockRejectedValueOnce(new Error('boom'));
    render(<SelfConsentPanel onClose={() => undefined} />);
    await waitFor(() => expect(mocks.listSelfConsent).toHaveBeenCalled());
    expect(screen.queryByTestId('self-consent-title')).toBeNull();
  });

  it('empty list: the panel does not render', async () => {
    mocks.listSelfConsent.mockResolvedValue({ members: [] });
    render(<SelfConsentPanel onClose={() => undefined} />);
    await waitFor(() => expect(mocks.listSelfConsent).toHaveBeenCalled());
    expect(screen.queryByTestId('self-consent-title')).toBeNull();
  });

  it('null adapter (mock/supabase): the panel does not render and does not crash', () => {
    state.apiNull = true;
    render(<SelfConsentPanel onClose={() => undefined} />);
    expect(screen.queryByTestId('self-consent-title')).toBeNull();
  });
});

describe('SelfConsentPanel history timeline (v411 AC3)', () => {
  it('manage opens: getSelfConsentEvents is called, history rows render chronologically', async () => {
    mocks.getSelfConsentEvents.mockResolvedValue({
      records: [
        { id: 'rec-a', memberId: 'm-self', action: 'grant', scope: 'share', note: null, at: '2026-10-01T00:00:00.000Z' },
        { id: 'rec-b', memberId: 'm-self', action: 'revoke', scope: 'share', note: 'tarik', at: '2026-10-02T00:00:00.000Z' },
      ],
    });
    render(<SelfConsentPanel onClose={() => undefined} />);
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-consent-manage-${ENTRY.memberId}`)));
    await waitFor(() => expect(mocks.getSelfConsentEvents).toHaveBeenCalledWith('m-self'));
    const box = await waitFor(() => screen.getByTestId(`self-consent-history-${ENTRY.memberId}`));
    expect(box).toBeTruthy();
    expect(screen.getByTestId('self-consent-history-row-rec-a').textContent).toContain('grant');
    expect(screen.getByTestId('self-consent-history-row-rec-b').textContent).toContain('revoke');
    expect(screen.getByTestId('self-consent-history-row-rec-b').textContent).toContain('tarik');
  });

  it('empty history: the noHistory text renders, without crashing', async () => {
    mocks.getSelfConsentEvents.mockResolvedValue({ records: [] });
    render(<SelfConsentPanel onClose={() => undefined} />);
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-consent-manage-${ENTRY.memberId}`)));
    await waitFor(() => expect(mocks.getSelfConsentEvents).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId(`self-consent-history-${ENTRY.memberId}`).textContent).toContain('Belum ada catatan'));
  });

  it('getSelfConsentEvents fails: empty array fallback, the panel stays alive', async () => {
    mocks.getSelfConsentEvents.mockRejectedValueOnce(new Error('boom'));
    render(<SelfConsentPanel onClose={() => undefined} />);
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-consent-manage-${ENTRY.memberId}`)));
    await waitFor(() => expect(mocks.getSelfConsentEvents).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId(`self-consent-history-${ENTRY.memberId}`).textContent).toContain('Belum ada catatan'));
    expect(screen.getByTestId(`self-consent-grant-${ENTRY.memberId}`)).toBeTruthy();
  });
});

describe('SelfConsentPanel data erasure (v420 AC2/AC5)', () => {
  it('manage opens: getErasure is called, status none renders the request button', async () => {
    render(<SelfConsentPanel onClose={() => undefined} />);
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-consent-manage-${ENTRY.memberId}`)));
    await waitFor(() => expect(mocks.getErasure).toHaveBeenCalledWith('m-self'));
    await waitFor(() => expect(screen.getByTestId(`self-erasure-request-${ENTRY.memberId}`)).toBeTruthy());
    expect(screen.queryByTestId(`self-erasure-pending-${ENTRY.memberId}`)).toBeNull();
  });

  it('request: explicit confirmation dialog renders, Cancel closes without calling the adapter, confirming calls requestErasure', async () => {
    render(<SelfConsentPanel onClose={() => undefined} />);
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-consent-manage-${ENTRY.memberId}`)));
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-erasure-request-${ENTRY.memberId}`)));
    const dialog = screen.getByTestId(`self-erasure-confirm-${ENTRY.memberId}`);
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(screen.getByTestId(`self-erasure-confirm-body-${ENTRY.memberId}`).textContent).toContain('permanen');
    fireEvent.click(screen.getByTestId(`self-erasure-confirm-cancel-${ENTRY.memberId}`));
    expect(screen.queryByTestId(`self-erasure-confirm-${ENTRY.memberId}`)).toBeNull();
    expect(mocks.requestErasure).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId(`self-erasure-request-${ENTRY.memberId}`));
    fireEvent.click(screen.getByTestId(`self-erasure-confirm-accept-${ENTRY.memberId}`));
    await waitFor(() => expect(mocks.requestErasure).toHaveBeenCalledWith('m-self'));
    await waitFor(() => expect(screen.getByTestId(`self-erasure-pending-${ENTRY.memberId}`)).toBeTruthy());
  });

  it('pending: the cancel button renders and calls cancelErasure, status returns to none', async () => {
    mocks.getErasure.mockResolvedValueOnce({ status: 'pending', requestedAt: '2026-10-01T00:00:00.000Z', completedAt: null });
    render(<SelfConsentPanel onClose={() => undefined} />);
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-consent-manage-${ENTRY.memberId}`)));
    const cancelBtn = await waitFor(() => screen.getByTestId(`self-erasure-cancel-${ENTRY.memberId}`));
    fireEvent.click(cancelBtn);
    await waitFor(() => expect(mocks.cancelErasure).toHaveBeenCalledWith('m-self'));
    await waitFor(() => expect(screen.getByTestId(`self-erasure-request-${ENTRY.memberId}`)).toBeTruthy());
  });

  it('requestErasure fails: the inline error message renders without closing the dialog', async () => {
    mocks.requestErasure.mockRejectedValueOnce(new Error('ERASURE_CONFLICT'));
    render(<SelfConsentPanel onClose={() => undefined} />);
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-consent-manage-${ENTRY.memberId}`)));
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-erasure-request-${ENTRY.memberId}`)));
    fireEvent.click(screen.getByTestId(`self-erasure-confirm-accept-${ENTRY.memberId}`));
    await waitFor(() => expect(screen.getByTestId(`self-erasure-error-${ENTRY.memberId}`).textContent).toBe('ERASURE_CONFLICT'));
    expect(screen.getByTestId(`self-erasure-confirm-${ENTRY.memberId}`)).toBeTruthy();
  });

  it('Esc closes the confirmation dialog without calling the adapter', async () => {
    render(<SelfConsentPanel onClose={() => undefined} />);
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-consent-manage-${ENTRY.memberId}`)));
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-erasure-request-${ENTRY.memberId}`)));
    expect(screen.getByTestId(`self-erasure-confirm-${ENTRY.memberId}`)).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId(`self-erasure-confirm-${ENTRY.memberId}`)).toBeNull();
    expect(mocks.requestErasure).not.toHaveBeenCalled();
  });

  it('getErasure fails: the loadFailed message renders, the section stays alive', async () => {
    mocks.getErasure.mockRejectedValueOnce(new Error('boom'));
    render(<SelfConsentPanel onClose={() => undefined} />);
    fireEvent.click(await waitFor(() => screen.getByTestId(`self-consent-manage-${ENTRY.memberId}`)));
    await waitFor(() => expect(mocks.getErasure).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId(`self-erasure-error-${ENTRY.memberId}`).textContent).toContain('Gagal memuat'));
    expect(screen.getByTestId(`self-erasure-request-${ENTRY.memberId}`)).toBeTruthy();
  });

  it('null adapter: the erasure section does not render and does not crash', () => {
    state.apiNull = true;
    render(<SelfConsentPanel onClose={() => undefined} />);
    expect(screen.queryByTestId('self-consent-title')).toBeNull();
    expect(screen.queryByTestId(`self-erasure-${ENTRY.memberId}`)).toBeNull();
  });
});
