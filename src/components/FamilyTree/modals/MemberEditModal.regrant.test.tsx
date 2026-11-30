/**
 * @vitest-environment jsdom
 *
 * S-07 regrant: clicking the Regrant button in the MemberEditModal Consent section
 * sends the action 'regrant' through the ConsentApi adapter. The button only
 * renders when the last state is revoked (matching the applyRecord reducer).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react';
import type { FamilyMember } from '../../../types/family';
import type { ConsentStateView } from '../../../lib/adapters';

const mockPostConsent = vi.fn();
const mockGetConsent = vi.fn();

vi.mock('react-i18next', async () => {
  const common = {
    id: (await import('../../../lib/i18n/locales/id/common.json')).default,
    en: (await import('../../../lib/i18n/locales/en/common.json')).default,
  } as Record<string, Record<string, unknown>>;
  const lookup = (lng: string, key: string): string => {
    let node: unknown = common[lng.startsWith('en') ? 'en' : 'id'];
    for (const part of key.split('.')) {
      node = (node as Record<string, unknown> | undefined)?.[part];
    }
    return typeof node === 'string' ? node : key;
  };
  return {
    useTranslation: () => ({
      t: (key: string) => key,
      i18n: {
        language: 'id',
        getFixedT: (lng: string) => (key: string) => lookup(lng, key),
      },
    }),
  };
});

vi.mock('../../../lib/adapters', () => ({
  getConsentApi: () => ({ getConsent: mockGetConsent, postConsent: mockPostConsent }),
}));

const { MemberEditModal } = await import('./MemberEditModal');

const member: FamilyMember = {
  id: 'm1',
  name: 'Test Member',
  birthDate: '1990-01-01',
  gender: 'male',
  isAlive: true,
  generation: 2,
  maritalStatus: 'single',
};

const revokedState: ConsentStateView = {
  granted: false,
  records: [
    { id: 'rec_1', memberId: 'm1', action: 'grant', scope: 'export photos', note: null, at: '2026-09-16T02:00:00.000Z' },
    { id: 'rec_2', memberId: 'm1', action: 'revoke', scope: 'export photos', note: null, at: '2026-09-16T03:00:00.000Z' },
  ],
};

beforeEach(() => {
  cleanup();
  mockPostConsent.mockReset();
  mockGetConsent.mockReset();
  mockGetConsent.mockResolvedValue(revokedState);
});

describe('MemberEditModal consent Regrant', () => {
  it('clicking Regrant sends the regrant action through the ConsentApi adapter', async () => {
    mockPostConsent.mockResolvedValue({
      record: { id: 'rec_3', memberId: 'm1', action: 'regrant', scope: 'export photos', note: null, at: '2026-09-16T04:00:00.000Z' },
      granted: true,
      privacyStatus: 'shared',
    });

    const { container, getByRole } = render(
      <MemberEditModal member={member} isOpen onClose={() => {}} onSave={() => {}} />,
    );

    const regrantButton = await waitFor(() => getByRole('button', { name: 'consent.regrantAction' }));

    const scopeInput = container.querySelector('#member-consent-scope') as HTMLInputElement;
    fireEvent.change(scopeInput, { target: { value: 'export photos' } });
    fireEvent.click(regrantButton);

    await waitFor(() => {
      expect(mockPostConsent).toHaveBeenCalledTimes(1);
    });
    expect(mockPostConsent).toHaveBeenCalledWith('m1', 'regrant', 'export photos', undefined);
  });

  it('renders error in role=alert element when ConsentApi throws an error', async () => {
    mockPostConsent.mockRejectedValue(new Error('illegal ledger transition'));

    const { container, getByRole } = render(
      <MemberEditModal member={member} isOpen onClose={() => {}} onSave={() => {}} />,
    );

    const regrantButton = await waitFor(() => getByRole('button', { name: 'consent.regrantAction' }));

    const scopeInput = container.querySelector('#member-consent-scope') as HTMLInputElement;
    fireEvent.change(scopeInput, { target: { value: 'export photos' } });
    fireEvent.click(regrantButton);

    const alertEl = await waitFor(() => getByRole('alert'));
    expect(alertEl.textContent).toContain('illegal ledger transition');
  });
});
