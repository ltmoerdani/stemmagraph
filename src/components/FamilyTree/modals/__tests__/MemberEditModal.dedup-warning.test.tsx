/**
 * @vitest-environment jsdom
 *
 * GOAL v146 phase ii: wiring the non-blocking duplicate warning in MemberEditModal.
 * The store is loaded dynamically in the modal (import('../../../store/familyStore')), so
 * the mock only needs to provide useFamilyStore.getState().members.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react';
import type { FamilyMember } from '../../../../types/family';

const mockGetConsent = vi.fn();
const mockMembers: FamilyMember[] = [];

vi.mock('react-i18next', async () => {
  const common = {
    id: (await import('../../../../lib/i18n/locales/id/common.json')).default,
    en: (await import('../../../../lib/i18n/locales/en/common.json')).default,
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

vi.mock('../../../../lib/adapters', () => ({
  getConsentApi: () => ({ getConsent: mockGetConsent, postConsent: vi.fn() }),
}));

vi.mock('../../../../store/familyStore', () => ({
  useFamilyStore: {
    getState: () => ({ members: mockMembers }),
  },
}));

const { MemberEditModal } = await import('../MemberEditModal');

function makeMember(overrides: Partial<FamilyMember>): FamilyMember {
  return {
    id: 'x',
    name: 'Unnamed Person',
    birthDate: '1990-01-01',
    birthPlace: 'Bandung',
    gender: 'male',
    isAlive: true,
    generation: 1,
    maritalStatus: 'single',
    ...overrides,
  };
}

const selfMember = makeMember({ id: 'm1', name: 'Budi Santoso' });

beforeEach(() => {
  cleanup();
  mockGetConsent.mockReset();
  mockGetConsent.mockResolvedValue({ granted: true, records: [] });
  mockMembers.splice(0, mockMembers.length, selfMember);
});

describe('MemberEditModal duplicate warning (v146-ii)', () => {
  it('warning appears when there is a pair with score >= 80', async () => {
    mockMembers.push(makeMember({ id: 'm2', name: 'Budi Santoso', birthDate: '1990-05-05' }));

    const { queryByTestId } = render(
      <MemberEditModal member={selfMember} isOpen onClose={() => {}} onSave={() => {}} />,
    );

    await waitFor(() => {
      expect(queryByTestId('dedup-warning')).not.toBeNull();
    });
  });

  it('no warning when there is no similar pair', async () => {
    mockMembers.push(makeMember({ id: 'm3', name: 'Citra Dewi', birthDate: '1985-03-10', gender: 'female' }));

    const { queryByTestId } = render(
      <MemberEditModal member={selfMember} isOpen onClose={() => {}} onSave={() => {}} />,
    );

    await waitFor(() => {
      expect(mockGetConsent).toHaveBeenCalled();
    });
    expect(queryByTestId('dedup-warning')).toBeNull();
  });

  it('at most 3 warning rows are shown', async () => {
    mockMembers.push(
      makeMember({ id: 'm2', name: 'Budi Santoso' }),
      makeMember({ id: 'm3', name: 'Budi Santoso' }),
      makeMember({ id: 'm4', name: 'Budi Santoso' }),
      makeMember({ id: 'm5', name: 'Budi Santoso' }),
    );

    const { queryAllByTestId } = render(
      <MemberEditModal member={selfMember} isOpen onClose={() => {}} onSave={() => {}} />,
    );

    await waitFor(() => {
      expect(queryAllByTestId('dedup-warning-row').length).toBeGreaterThan(0);
    });
    expect(queryAllByTestId('dedup-warning-row')).toHaveLength(3);
  });

  it('reason labels render on the warning rows', async () => {
    mockMembers.push(makeMember({ id: 'm2', name: 'Budi Santoso' }));

    const { queryByTestId, getByText } = render(
      <MemberEditModal member={selfMember} isOpen onClose={() => {}} onSave={() => {}} />,
    );

    await waitFor(() => {
      expect(queryByTestId('dedup-warning-row')).not.toBeNull();
    });
    expect(getByText('Nama depan sama')).not.toBeNull();
    expect(getByText('Nama belakang sama')).not.toBeNull();
    expect(getByText('Tahun lahir sama')).not.toBeNull();
  });

  it('save is still called while the warning shows (non-blocking)', async () => {
    mockMembers.push(makeMember({ id: 'm2', name: 'Budi Santoso' }));
    const onSave = vi.fn();

    const { queryByTestId, getByRole } = render(
      <MemberEditModal member={selfMember} isOpen onClose={() => {}} onSave={onSave} />,
    );

    await waitFor(() => {
      expect(queryByTestId('dedup-warning')).not.toBeNull();
    });

    fireEvent.click(getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });
  });

  it('the warning disappears when the name is changed to a unique one', async () => {
    mockMembers.push(makeMember({ id: 'm2', name: 'Budi Santoso' }));

    const { queryByTestId, container } = render(
      <MemberEditModal member={selfMember} isOpen onClose={() => {}} onSave={() => {}} />,
    );

    await waitFor(() => {
      expect(queryByTestId('dedup-warning')).not.toBeNull();
    });

    const nameInput = container.querySelector('#member-name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Zulkarnain Wirya' } });

    await waitFor(() => {
      expect(queryByTestId('dedup-warning')).toBeNull();
    });
  });
});
