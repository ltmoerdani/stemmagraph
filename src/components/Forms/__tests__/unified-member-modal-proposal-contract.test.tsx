/**
 * @vitest-environment jsdom
 *
 * Editor 400 regression: the UnifiedMemberModal propose path put marga in
 * afterJson, while MEMBER_PROPOSAL_FIELDS previously did not include it so
 * every marga proposal was rejected with CHANGE_PAYLOAD_INVALID. This test locks the
 * modal afterJson shape against the real proposal contract (validateTargetSnapshot),
 * not against a string literal.
 *
 * The store, dashboard, and adapters are mocked following the
 * unified-member-modal-marga.test.tsx pattern; tree role = editor so the modal enters
 * the propose path (owner gate).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import idCommon from '../../../lib/i18n/locales/id/common.json';
import enCommon from '../../../lib/i18n/locales/en/common.json';
import type { FamilyMember } from '../../../types/family';
import { validateTargetSnapshot } from '../../../lib/changes';
import { UnifiedMemberModal } from '../UnifiedMemberModal';

const mocks = vi.hoisted(() => ({
  language: 'id' as 'id' | 'en',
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

vi.mock('../../../lib/genealogy/leksikon-bank', () => ({
  suggestMargaValues: () => [],
}));

vi.mock('../../../store/familyStore', () => ({
  useFamilyStore: () => ({
    addMember: mocks.addMember,
    updateMember: mocks.updateMember,
    addMemberWithRelationship: mocks.addMemberWithRelationship,
    currentFamilyTreeId: 'tree-1',
    selectedMember: null,
    setSelectedMember: vi.fn(),
  }),
}));

vi.mock('../../../store/dashboardStore', () => ({
  useDashboardStore: (selector: (state: unknown) => unknown) =>
    selector({ familyTrees: [{ id: 'tree-1', role: 'editor' }] }),
}));

vi.mock('../../../lib/adapters', () => ({
  getChangeReviewApi: () => ({ createChangeProposal: mocks.createChangeProposal }),
  getDuplicateCheckApi: () => null,
  getMergeApi: () => null,
  getMemberPhotoApi: () => null,
}));

function anggota(overrides: Record<string, unknown> = {}): FamilyMember {
  return {
    id: 'm-1',
    name: 'Opung Sitompul',
    gender: 'male',
    birthDate: '1950-01-01',
    deathDate: '2020-05-10',
    isAlive: false,
    generation: 2,
    maritalStatus: 'single',
    ...overrides,
  } as unknown as FamilyMember;
}

beforeEach(() => {
  mocks.language = 'id';
  mocks.createChangeProposal.mockResolvedValue({ id: 'p-1' });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('propose editor: afterJson passes the member proposal contract', () => {
  it('marga is sent along and the snapshot passes validateTargetSnapshot', async () => {
    render(<UnifiedMemberModal isOpen onClose={vi.fn()} editingMember={anggota()} />);

    fireEvent.change(screen.getByLabelText(idCommon.form.margaLabel), { target: { value: 'Simanjuntak' } });
    fireEvent.change(screen.getByLabelText(new RegExp(idCommon.changeReview.reasonNoteLabel)), {
      target: { value: 'Misspelled marga' },
    });
    fireEvent.submit(document.querySelector('form')!);

    await waitFor(() => expect(mocks.createChangeProposal).toHaveBeenCalled());
    const input = mocks.createChangeProposal.mock.calls[0]?.[1] as {
      afterJson: Record<string, unknown>;
      reasonNote: string;
    };
    expect(input.afterJson['marga']).toBe('Simanjuntak');
    expect(validateTargetSnapshot('member', input.afterJson)).toEqual({ ok: true });
    expect(input.reasonNote).toBe('Misspelled marga');
  });

  it('an empty marga is sent as null and still passes the contract', async () => {
    render(<UnifiedMemberModal isOpen onClose={vi.fn()} editingMember={anggota({ marga: 'Old' })} />);

    fireEvent.change(screen.getByLabelText(idCommon.form.margaLabel), { target: { value: '   ' } });
    fireEvent.change(screen.getByLabelText(new RegExp(idCommon.changeReview.reasonNoteLabel)), {
      target: { value: 'Marga unknown' },
    });
    fireEvent.submit(document.querySelector('form')!);

    await waitFor(() => expect(mocks.createChangeProposal).toHaveBeenCalled());
    const input = mocks.createChangeProposal.mock.calls[0]?.[1] as { afterJson: Record<string, unknown> };
    expect(input.afterJson['marga']).toBeNull();
    expect(validateTargetSnapshot('member', input.afterJson)).toEqual({ ok: true });
  });
});
