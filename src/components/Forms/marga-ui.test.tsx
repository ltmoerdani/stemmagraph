/**
 * @vitest-environment jsdom
 *
 * Marga UI test v242i-ui-tests: the marga input in UnifiedMemberModal (label,
 * helper, prefill, trim, empty value) and the conditional display in
 * MemberDetailSidebar. The i18n text is read from the real locales through the
 * react-i18next mock; the store and adapter are mocked. Functional assertions only.
 *
 * Component contract (read first-hand from UnifiedMemberModal.tsx): the modal has no
 * onCreate/onUpdate callback, the add path calls the store addMember, the
 * owner edit path calls the store updateMember. The name label in the modal is hardcoded
 * "Full Name" (not via i18n), the submit button is "SAVE" or "UPDATE".
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import idCommon from '../../lib/i18n/locales/id/common.json';
import enCommon from '../../lib/i18n/locales/en/common.json';
import type { FamilyMember } from '../../types/family';
import { UnifiedMemberModal } from './UnifiedMemberModal';
import { MemberDetailSidebar } from '../Sidebar/MemberDetailSidebar';

const mocks = vi.hoisted(() => ({
  language: 'id' as 'id' | 'en',
  selectedMember: null as FamilyMember | null,
  addMember: vi.fn(),
  updateMember: vi.fn(),
  addMemberWithRelationship: vi.fn(),
  createChangeProposal: vi.fn(),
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
    t: (key: string) => ambilTeks(mocks.language === 'id' ? idCommon : enCommon, key),
    i18n: { language: mocks.language },
  }),
}));

// Selector-aware: the sidebar derives a state slice through
// useFamilyStore((s) => s.members), so the mock must return the full state
// when called with a selector (not just the modal action object).
vi.mock('../../store/familyStore', () => ({
  useFamilyStore: (selector?: (state: unknown) => unknown) => {
    const state = {
      members: [],
      addMember: mocks.addMember,
      updateMember: mocks.updateMember,
      addMemberWithRelationship: mocks.addMemberWithRelationship,
      currentFamilyTreeId: 'tree-1',
      selectedMember: mocks.selectedMember,
      setSelectedMember: vi.fn(),
    };
    return typeof selector === 'function' ? selector(state) : state;
  },
}));

vi.mock('../../store/dashboardStore', () => ({
  useDashboardStore: (selector: (state: unknown) => unknown) =>
    selector({ familyTrees: [{ id: 'tree-1', role: 'owner' }] }),
}));

// Partial mock: the original module is spread so the other adapter surfaces used by
// the sidebar (comment, stats, photo, merge) still exist. Without this the
// MemberDetailSidebar render fails because exports are not defined in the mock.
vi.mock('../../lib/adapters', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/adapters')>();
  return {
    ...actual,
    getChangeReviewApi: () => ({ createChangeProposal: mocks.createChangeProposal }),
    // The modal path calls the duplicate check on create and the merge/unmerge
    // dialog. null = not available (non-server path), so the old
    // flow still runs.
    getDuplicateCheckApi: () => null,
    getMergeApi: () => null,
    getMemberPhotoApi: () => null,
  };
});

vi.mock('../../hooks/useKinshipGraph', () => ({
  useKinshipGraph: () => ({ graph: null, selectedMember: null }),
}));

function anggota(override: Partial<FamilyMember> = {}): FamilyMember {
  return {
    id: 'm1',
    name: 'Test Child',
    gender: 'male',
    birthDate: '1990-01-01',
    isAlive: true,
    maritalStatus: 'single',
    generation: 1,
    ...override,
  } as unknown as FamilyMember;
}

function isiNamaDanSubmit(nama = 'John') {
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: nama } });
  fireEvent.submit(document.querySelector('form')!);
}

beforeEach(() => {
  mocks.language = 'id';
  mocks.selectedMember = null;
  mocks.addMember.mockResolvedValue('m-baru');
  mocks.updateMember.mockResolvedValue(undefined);
  mocks.addMemberWithRelationship.mockResolvedValue('m-baru');
  mocks.createChangeProposal.mockResolvedValue({ id: 'p1' });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('marga UI: UnifiedMemberModal', () => {
  it('1. add mode shows the marga label and helper from i18n', () => {
    render(<UnifiedMemberModal isOpen onClose={vi.fn()} />);
    expect(screen.getByLabelText(idCommon.form.margaLabel)).toBeTruthy();
    expect(screen.getByText(idCommon.form.margaHelper)).toBeTruthy();
    expect(idCommon.form.margaHelper).toContain('marga');
    expect(idCommon.form.margaHelper).toContain('merga');
    expect(idCommon.form.margaHelper).toContain('morga');
    expect(idCommon.form.margaHelper).toContain('fam');
  });

  it('2. locale en uses the Clan name label', () => {
    mocks.language = 'en';
    render(<UnifiedMemberModal isOpen onClose={vi.fn()} />);
    expect(screen.getByLabelText(enCommon.form.margaLabel)).toBeTruthy();
    expect(enCommon.form.margaLabel).toBe('Clan name');
  });

  it('3. edit mode is prefilled with the editingMember marga value', () => {
    render(
      <UnifiedMemberModal isOpen onClose={vi.fn()} editingMember={anggota({ marga: 'Simanjuntak' })} />,
    );
    const input = screen.getByLabelText(idCommon.form.margaLabel) as HTMLInputElement;
    expect(input.value).toBe('Simanjuntak');
  });

  it('4. add mode without marga: the input starts empty', () => {
    render(<UnifiedMemberModal isOpen onClose={vi.fn()} />);
    const input = screen.getByLabelText(idCommon.form.margaLabel) as HTMLInputElement;
    expect(input.value).toBe('');
  });

  it('5. add submit with a marga containing spaces: sent trimmed', async () => {
    render(<UnifiedMemberModal isOpen onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(idCommon.form.margaLabel), {
      target: { value: '  Marga X  ' },
    });
    isiNamaDanSubmit();
    await waitFor(() => expect(mocks.addMember).toHaveBeenCalled());
    const payload = mocks.addMember.mock.calls[0][0] as FamilyMember;
    expect(payload.marga).toBe('Marga X');
  });

  it('6. add submit with an empty marga: the marga field is undefined', async () => {
    render(<UnifiedMemberModal isOpen onClose={vi.fn()} />);
    isiNamaDanSubmit();
    await waitFor(() => expect(mocks.addMember).toHaveBeenCalled());
    const payload = mocks.addMember.mock.calls[0][0] as FamilyMember;
    expect(payload.marga).toBeUndefined();
  });

  it('7. owner edit submit with an empty marga: updateMember receives undefined', async () => {
    render(
      <UnifiedMemberModal isOpen onClose={vi.fn()} editingMember={anggota({ marga: 'Old' })} />,
    );
    fireEvent.change(screen.getByLabelText(idCommon.form.margaLabel), { target: { value: '   ' } });
    isiNamaDanSubmit();
    await waitFor(() => expect(mocks.updateMember).toHaveBeenCalled());
    const payload = mocks.updateMember.mock.calls[0][1] as Partial<FamilyMember>;
    expect(payload.marga).toBeUndefined();
  });
});

describe('marga UI: MemberDetailSidebar', () => {
  it('8. marga filled: the marga value renders in the sidebar', () => {
    mocks.selectedMember = anggota({ marga: 'Simanjuntak' });
    render(<MemberDetailSidebar />);
    expect(screen.getByText('Simanjuntak')).toBeTruthy();
  });

  it('9. marga empty: the marga row does not render', () => {
    mocks.selectedMember = anggota({});
    render(<MemberDetailSidebar />);
    expect(screen.queryByText('Simanjuntak')).toBeNull();
  });
});
