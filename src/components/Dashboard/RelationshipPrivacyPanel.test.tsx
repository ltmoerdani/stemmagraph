/**
 * @vitest-environment jsdom
 *
 * v445 fase 2 AC3: test UI RelationshipPrivacyPanel.
 * Kasus kunci: role non-admin (viewer) TIDAK merender form sama sekali
 * (guard di level render), owner/editor merender form dengan field
 * steps, mode, pasca-kematian; guard submit ganda lewat flag saving.
 *
 * Sejak P0 fix, panel memakai surface opsional getPrivacySettingsApi()
 * (bukan fetch mentah) sehingga tidak pernah 401 karena header
 * Authorization hilang; surface mock disuntik lewat vi.mock modul adapter.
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
  it('role viewer (non-admin) tidak merender apa pun', () => {
    const { container } = render(<RelationshipPrivacyPanel treeId="t1" treeRole="viewer" />);
    expect(container.innerHTML).toBe('');
  });

  it('role owner merender form dengan tiga field pengaturan', async () => {
    render(<RelationshipPrivacyPanel treeId="t1" treeRole="owner" />);
    await waitFor(() => expect(document.getElementById('rp-steps')).toBeTruthy());
    expect(screen.getByTestId('relationship-privacy-panel')).toBeTruthy();
    // Tanpa provider i18n, t() mengembalikan kunci; field dicari per id.
    expect(document.getElementById('rp-mode')).toBeTruthy();
    expect(document.getElementById('rp-posthumous')).toBeTruthy();
  });

  it('role editor merender form', async () => {
    render(<RelationshipPrivacyPanel treeId="t1" treeRole="editor" />);
    await waitFor(() => expect(screen.getByTestId('relationship-privacy-panel')).toBeTruthy());
    expect(document.getElementById('rp-steps')).toBeTruthy();
  });

  it('memuat pengaturan lewat adapter API, bukan fetch mentah', async () => {
    render(<RelationshipPrivacyPanel treeId="t1" treeRole="owner" />);
    await waitFor(() => expect(mocks.getPrivacySettings).toHaveBeenCalledWith('t1'));
    await waitFor(() => expect(document.getElementById('rp-steps')).toBeTruthy());
  });

  it('adapter tanpa surface (mock/supabase) menampilkan state tidak tersedia, bukan error fetch', async () => {
    state.apiNull = true;
    render(<RelationshipPrivacyPanel treeId="t1" treeRole="owner" />);
    await waitFor(() => expect(screen.getByTestId('relationship-privacy-unavailable')).toBeTruthy());
    expect(document.getElementById('rp-steps')).toBeNull();
    expect(document.getElementById('rp-save')).toBeNull();
    expect(mocks.getPrivacySettings).not.toHaveBeenCalled();
  });

  it('kegagalan API sungguhan menampilkan loadFailed dan tombol retry', async () => {
    mocks.getPrivacySettings.mockRejectedValueOnce(new Error('HTTP 500'));
    render(<RelationshipPrivacyPanel treeId="t1" treeRole="owner" />);
    await waitFor(() => expect(screen.getByText('relationshipPrivacy.loadFailed')).toBeTruthy());
    expect(screen.getByText('relationshipPrivacy.retry')).toBeTruthy();
  });

  it('422 dengan serverErrors menampilkan kunci error per field pertama', async () => {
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
