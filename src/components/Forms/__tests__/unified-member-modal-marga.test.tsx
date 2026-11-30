/**
 * @vitest-environment jsdom
 *
 * Marga suggestion wiring test v250-ii: the ADD-ONLY suggestion row below the
 * UnifiedMemberModal marga input. suggestMargaValues is mocked so the bank
 * scenario is controlled; the store and adapter are mocked following the
 * marga-ui.test.tsx pattern. Functional assertions: suggestions render, a click
 * fills formData.marga, an empty bank, i18n labels, the last value wins,
 * manual typing still works.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import idCommon from '../../../lib/i18n/locales/id/common.json';
import enCommon from '../../../lib/i18n/locales/en/common.json';
import { UnifiedMemberModal } from '../UnifiedMemberModal';

const mocks = vi.hoisted(() => ({
  language: 'id' as 'id' | 'en',
  // Vitest 4: vi.fn only accepts one type argument (the function type).
  suggestMargaValues: vi.fn<() => string[]>(),
  addMember: vi.fn(),
  updateMember: vi.fn(),
  addMemberWithRelationship: vi.fn(),
  createChangeProposal: vi.fn(),
}));

vi.mock('../../../lib/genealogy/leksikon-bank', () => ({
  suggestMargaValues: mocks.suggestMargaValues,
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
    selector({ familyTrees: [{ id: 'tree-1', role: 'owner' }] }),
}));

vi.mock('../../../lib/adapters', () => ({
  getChangeReviewApi: () => ({ createChangeProposal: mocks.createChangeProposal }),
}));

function inputMarga() {
  return screen.getByLabelText(idCommon.form.margaLabel) as HTMLInputElement;
}

beforeEach(() => {
  mocks.language = 'id';
  mocks.addMember.mockResolvedValue('m-baru');
  mocks.updateMember.mockResolvedValue(undefined);
  mocks.addMemberWithRelationship.mockResolvedValue('m-baru');
  mocks.createChangeProposal.mockResolvedValue({ id: 'p1' });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('marga suggestion wiring v250-ii: UnifiedMemberModal', () => {
  it('1. suggestions from suggestMargaValues render as buttons below the marga input', () => {
    mocks.suggestMargaValues.mockReturnValue(['Simanjuntak', 'Sitompul']);
    render(<UnifiedMemberModal isOpen onClose={vi.fn()} />);
    expect(screen.getByText(idCommon.form.margaSuggestLabel)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gunakan saran marga Simanjuntak' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gunakan saran marga Sitompul' })).toBeTruthy();
  });

  it('2. clicking a suggestion fills the marga input', () => {
    mocks.suggestMargaValues.mockReturnValue(['Simanjuntak', 'Sitompul']);
    render(<UnifiedMemberModal isOpen onClose={vi.fn()} />);
    expect(inputMarga().value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Gunakan saran marga Simanjuntak' }));
    expect(inputMarga().value).toBe('Simanjuntak');
  });

  it('3. empty bank: the suggestion row does not render, the marga helper still renders', () => {
    mocks.suggestMargaValues.mockReturnValue([]);
    render(<UnifiedMemberModal isOpen onClose={vi.fn()} />);
    expect(screen.queryByText(idCommon.form.margaSuggestLabel)).toBeNull();
    expect(screen.queryByRole('button', { name: /Gunakan saran marga/ })).toBeNull();
    expect(screen.getByText(idCommon.form.margaHelper)).toBeTruthy();
    expect(mocks.suggestMargaValues).toHaveBeenCalledTimes(1);
  });

  it('4. the en i18n label renders when locale is en', () => {
    mocks.language = 'en';
    mocks.suggestMargaValues.mockReturnValue(['Simanjuntak']);
    render(<UnifiedMemberModal isOpen onClose={vi.fn()} />);
    expect(screen.getByText(enCommon.form.margaSuggestLabel)).toBeTruthy();
    expect(enCommon.form.margaSuggestLabel).toBe('Suggestions:');
    expect(enCommon.form.margaSuggestAria).toBe('Use marga suggestion');
    expect(
      screen.getByRole('button', { name: `${enCommon.form.margaSuggestAria} Simanjuntak` }),
    ).toBeTruthy();
  });

  it('5. clicking two different suggestions: the last value wins', () => {
    mocks.suggestMargaValues.mockReturnValue(['Simanjuntak', 'Sitompul']);
    render(<UnifiedMemberModal isOpen onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Gunakan saran marga Simanjuntak' }));
    fireEvent.click(screen.getByRole('button', { name: 'Gunakan saran marga Sitompul' }));
    expect(inputMarga().value).toBe('Sitompul');
  });

  it('6. manual typing still works after suggestions render', () => {
    mocks.suggestMargaValues.mockReturnValue(['Simanjuntak', 'Sitompul']);
    render(<UnifiedMemberModal isOpen onClose={vi.fn()} />);
    fireEvent.change(inputMarga(), { target: { value: 'Sihombing' } });
    expect(inputMarga().value).toBe('Sihombing');
    fireEvent.click(screen.getByRole('button', { name: 'Gunakan saran marga Sitompul' }));
    expect(inputMarga().value).toBe('Sitompul');
    fireEvent.change(inputMarga(), { target: { value: 'Sihombing' } });
    expect(inputMarga().value).toBe('Sihombing');
  });
});
