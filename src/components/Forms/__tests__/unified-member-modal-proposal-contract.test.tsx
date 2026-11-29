/**
 * @vitest-environment jsdom
 *
 * Regresi editor 400: jalur propose UnifiedMemberModal menaruh marga di
 * afterJson, sementara MEMBER_PROPOSAL_FIELDS dulu tidak memuatnya sehingga
 * setiap usulan bermarga ditolak CHANGE_PAYLOAD_INVALID. Test ini mengunci
 * bentuk afterJson modal terhadap kontrak proposal asli (validateTargetSnapshot),
 * bukan terhadap string literal.
 *
 * Store, dashboard, dan adapters di-mock mengikuti pola
 * unified-member-modal-marga.test.tsx; role tree = editor supaya modal masuk
 * jalur propose (owner gate).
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

describe('propose editor: afterJson lolos kontrak member proposal', () => {
  it('marga ikut terkirim dan snapshot diterima validateTargetSnapshot', async () => {
    render(<UnifiedMemberModal isOpen onClose={vi.fn()} editingMember={anggota()} />);

    fireEvent.change(screen.getByLabelText(idCommon.form.margaLabel), { target: { value: 'Simanjuntak' } });
    fireEvent.change(screen.getByLabelText(new RegExp(idCommon.changeReview.reasonNoteLabel)), {
      target: { value: 'Marga salah eja' },
    });
    fireEvent.submit(document.querySelector('form')!);

    await waitFor(() => expect(mocks.createChangeProposal).toHaveBeenCalled());
    const input = mocks.createChangeProposal.mock.calls[0]?.[1] as {
      afterJson: Record<string, unknown>;
      reasonNote: string;
    };
    expect(input.afterJson['marga']).toBe('Simanjuntak');
    expect(validateTargetSnapshot('member', input.afterJson)).toEqual({ ok: true });
    expect(input.reasonNote).toBe('Marga salah eja');
  });

  it('marga kosong dikirim null dan tetap lolos kontrak', async () => {
    render(<UnifiedMemberModal isOpen onClose={vi.fn()} editingMember={anggota({ marga: 'Lama' })} />);

    fireEvent.change(screen.getByLabelText(idCommon.form.margaLabel), { target: { value: '   ' } });
    fireEvent.change(screen.getByLabelText(new RegExp(idCommon.changeReview.reasonNoteLabel)), {
      target: { value: 'Marga tidak diketahui' },
    });
    fireEvent.submit(document.querySelector('form')!);

    await waitFor(() => expect(mocks.createChangeProposal).toHaveBeenCalled());
    const input = mocks.createChangeProposal.mock.calls[0]?.[1] as { afterJson: Record<string, unknown> };
    expect(input.afterJson['marga']).toBeNull();
    expect(validateTargetSnapshot('member', input.afterJson)).toEqual({ ok: true });
  });
});
