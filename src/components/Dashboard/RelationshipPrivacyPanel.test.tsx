/**
 * @vitest-environment jsdom
 *
 * v445 phase 2 AC3: RelationshipPrivacyPanel UI test.
 * Key cases: a non-admin role (viewer) does NOT render the form at all
 * (guard at render level), owner/editor render the form with the
 * steps, mode, post-death fields; double submit guarded via the saving flag.
 *
 * Since the P0 fix, the panel uses the optional surface getPrivacySettingsApi()
 * (not a raw fetch) so it never gets 401 because the Authorization header is
 * missing; the mock surface is injected through vi.mock of the adapter module.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RelationshipPrivacyPanel } from './RelationshipPrivacyPanel';

const mocks = vi.hoisted(() => ({
  getPrivacySettings: vi.fn(async () => ({
    relationshipSteps: 2,
    relationshipMode: 'redact-full',
    posthumousYears: 30,
  })),
  updatePrivacySettings: vi.fn(async (_treeId: string, value: unknown) => value),
}));

const state = vi.hoisted(() => ({ apiNull: false }));

vi.mock('../../lib/adapters', () => ({
  getPrivacySettingsApi: () =>
    state.apiNull
      ? null
      : {
          getPrivacySettings: mocks.getPrivacySettings,
          updatePrivacySettings: mocks.updatePrivacySettings,
        },
}));

beforeEach(() => {
  mocks.getPrivacySettings.mockReset();
  mocks.getPrivacySettings.mockResolvedValue({
    relationshipSteps: 2,
    relationshipMode: 'redact-full',
    posthumousYears: 30,
  });
  mocks.updatePrivacySettings.mockReset();
  mocks.updatePrivacySettings.mockImplementation(async (_treeId: string, value: unknown) => value);
  state.apiNull = false;
  cleanup();
});

describe('RelationshipPrivacyPanel (v445 AC3)', () => {
  it('viewer role (non-admin) renders nothing', () => {
    const { container } = render(<RelationshipPrivacyPanel treeId="t1" treeRole="viewer" />);
    expect(container.innerHTML).toBe('');
  });

  it('owner role renders the form with three settings fields', async () => {
    render(<RelationshipPrivacyPanel treeId="t1" treeRole="owner" />);
    await waitFor(() => expect(document.getElementById('rp-steps')).toBeTruthy());
    expect(screen.getByTestId('relationship-privacy-panel')).toBeTruthy();
    // Without an i18n provider, t() returns the key; fields are looked up by id.
    expect(document.getElementById('rp-mode')).toBeTruthy();
    expect(document.getElementById('rp-posthumous')).toBeTruthy();
  });

  it('editor role renders the form', async () => {
    render(<RelationshipPrivacyPanel treeId="t1" treeRole="editor" />);
    await waitFor(() => expect(screen.getByTestId('relationship-privacy-panel')).toBeTruthy());
    expect(document.getElementById('rp-steps')).toBeTruthy();
  });

  it('loads settings through the API adapter, not a raw fetch', async () => {
    render(<RelationshipPrivacyPanel treeId="t1" treeRole="owner" />);
    await waitFor(() => expect(mocks.getPrivacySettings).toHaveBeenCalledWith('t1'));
    await waitFor(() => expect(document.getElementById('rp-steps')).toBeTruthy());
  });

  it('adapter without surface (mock/supabase) shows the unavailable state, not a fetch error', async () => {
    state.apiNull = true;
    render(<RelationshipPrivacyPanel treeId="t1" treeRole="owner" />);
    await waitFor(() => expect(screen.getByTestId('relationship-privacy-unavailable')).toBeTruthy());
    expect(document.getElementById('rp-steps')).toBeNull();
    expect(document.getElementById('rp-save')).toBeNull();
    expect(mocks.getPrivacySettings).not.toHaveBeenCalled();
  });

  it('a real API failure shows loadFailed and the retry button', async () => {
    mocks.getPrivacySettings.mockRejectedValueOnce(new Error('HTTP 500'));
    render(<RelationshipPrivacyPanel treeId="t1" treeRole="owner" />);
    await waitFor(() => expect(screen.getByText('relationshipPrivacy.loadFailed')).toBeTruthy());
    expect(screen.getByText('relationshipPrivacy.retry')).toBeTruthy();
  });

  it('422 with serverErrors shows the per-field error key for the first field', async () => {
    const rejection = Object.assign(new Error('HTTP 422'), {
      serverErrors: ['relationshipPrivacy.error.stepsOutOfRange'],
    });
    mocks.updatePrivacySettings.mockRejectedValueOnce(rejection);
    render(<RelationshipPrivacyPanel treeId="t1" treeRole="owner" />);
    await waitFor(() => expect(document.getElementById('rp-steps')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'relationshipPrivacy.save' }));

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe('relationshipPrivacy.error.stepsOutOfRange'),
    );
    expect(mocks.updatePrivacySettings).toHaveBeenCalledTimes(1);
  });
});
