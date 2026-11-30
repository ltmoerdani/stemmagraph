/**
 * @vitest-environment jsdom
 *
 * GOAL v148-i: mount DedupReviewPanel into the family store.
 * useFamilyStore is mocked via vi.mock with fixture state so the
 * component is tested as a pure store-to-panel bridge. The render pattern
 * follows DedupReviewPanel.test.tsx (deterministic candidate fixtures)
 * and react-i18next is mocked minimally to pick the id/en locale.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { FamilyMember } from '../../../types/family';
import { DedupReviewMount } from '../DedupReviewMount';

const { mockState, setLanguage, decisionsSpy } = vi.hoisted(() => ({
  mockState: { members: [] as FamilyMember[] },
  setLanguage: vi.fn(),
  decisionsSpy: vi.fn(),
}));

vi.mock('../../../store/familyStore', () => ({
  useFamilyStore: (selector: (s: { members: FamilyMember[] }) => unknown) =>
    selector(mockState),
}));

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
      i18n: {
        get language() {
          return setLanguage();
        },
        getFixedT: (lng: string) => (key: string) => lookup(lng, key),
      },
    }),
  };
});

function member(partial: Partial<FamilyMember> & { id: string; name: string }): FamilyMember {
  return {
    birthDate: '',
    gender: 'male',
    ...partial,
  } as FamilyMember;
}

beforeEach(() => {
  mockState.members = [];
  setLanguage.mockReturnValue('id');
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const A = 'member-a';
const B = 'member-b';
const C = 'member-c';

function seedStrongAndReview(): void {
  // a+b: same first + last name + birth year => 100 (strong zone)
  // b+c: same first name + same birth year => 65 (review zone)
  mockState.members = [
    member({ id: A, name: 'Budi Santoso', birthDate: '1970-01-01' }),
    member({ id: B, name: 'Budi Santoso', birthDate: '1970-06-15' }),
    member({ id: C, name: 'Budi Wijaya', birthDate: '1970-03-03' }),
  ];
}

describe('DedupReviewMount', () => {
  it('case 1: computes candidates from the members store and renders the two-zone panel', () => {
    seedStrongAndReview();
    render(<DedupReviewMount onDecision={decisionsSpy} />);
    expect(screen.getByTestId('dedup-summary').textContent).toBe('1 kuat, 2 tinjau');
    expect(screen.getByTestId(`dedup-pair-${A}::${B}`)).toBeTruthy();
    expect(screen.getByTestId(`dedup-pair-${B}::${C}`)).toBeTruthy();
    expect(screen.getByTestId(`dedup-pair-${A}::${C}`)).toBeTruthy();
  });

  it('case 2: candidates below 60 do not appear (REVIEW_MIN_SCORE threshold)', () => {
    mockState.members = [
      member({ id: A, name: 'Budi Santoso', birthDate: '1970-01-01' }),
      member({ id: C, name: 'Andi Wijaya', birthDate: '1985-03-03' }),
    ];
    render(<DedupReviewMount onDecision={decisionsSpy} />);
    expect(screen.getByTestId('dedup-empty-strong')).toBeTruthy();
    expect(screen.getByTestId('dedup-empty-review')).toBeTruthy();
    expect(screen.queryByTestId(`dedup-pair-${A}::${C}`)).toBeNull();
  });

  it('case 3: an empty store produces two empty states without errors', () => {
    render(<DedupReviewMount onDecision={decisionsSpy} />);
    expect(screen.getByTestId('dedup-empty-strong')).toBeTruthy();
    expect(screen.getByTestId('dedup-empty-review')).toBeTruthy();
  });

  it('case 4: onDecision is forwarded to the panel (clicking the Accept button)', async () => {
    const { fireEvent } = await import('@testing-library/react');
    mockState.members = [
      member({ id: A, name: 'Budi Santoso', birthDate: '1970-01-01' }),
      member({ id: B, name: 'Budi Santoso', birthDate: '1970-06-15' }),
    ];
    render(<DedupReviewMount onDecision={decisionsSpy} />);
    fireEvent.click(screen.getByTestId(`dedup-accept-${A}::${B}`));
    expect(decisionsSpy).toHaveBeenCalledTimes(1);
    expect(decisionsSpy).toHaveBeenCalledWith(`${A}::${B}`, 'ACCEPT');
  });

  it('case 5: three decision buttons are available per pair', () => {
    mockState.members = [
      member({ id: A, name: 'Budi Santoso', birthDate: '1970-01-01' }),
      member({ id: B, name: 'Budi Santoso', birthDate: '1970-06-15' }),
    ];
    render(<DedupReviewMount onDecision={decisionsSpy} />);
    for (const d of ['accept', 'reject', 'skip']) {
      expect(screen.getByTestId(`dedup-${d}-${A}::${B}`)).toBeTruthy();
    }
  });

  it('case 6: locale en renders English labels', () => {
    setLanguage.mockReturnValue('en-US');
    seedStrongAndReview();
    render(<DedupReviewMount onDecision={decisionsSpy} />);
    expect(screen.getByTestId('dedup-summary').textContent).toBe('1 strong, 2 review');
    expect(screen.getByText('Strong similarity')).toBeTruthy();
  });

  it('case 7: two-word name mapping follows the toDedupPerson pattern (combined last name)', () => {
    // Dira + Budi: only the first name matches + different birth year => 45, below 60.
    // Dira Santoso + Budi Santoso: different first name + same last name => 35.
    // Dira 1970 / Dira 1970 pair with the same last name = 100.
    mockState.members = [
      member({ id: A, name: 'Dira Kusuma', birthDate: '1970-01-01' }),
      member({ id: B, name: 'Dira Kusuma', birthDate: '1970-07-07' }),
      member({ id: C, name: 'Budi Santoso', birthDate: '1980-01-01' }),
    ];
    render(<DedupReviewMount onDecision={decisionsSpy} />);
    expect(screen.getByTestId(`dedup-pair-${A}::${B}`)).toBeTruthy();
    expect(screen.getByTestId('dedup-summary').textContent).toBe('1 kuat, 0 tinjau');
  });

  it('case 8: members without a name are not paired (hasAnyName)', () => {
    mockState.members = [
      member({ id: A, name: '   ', birthDate: '1970-01-01' }),
      member({ id: B, name: '   ', birthDate: '1970-01-01' }),
    ];
    render(<DedupReviewMount onDecision={decisionsSpy} />);
    expect(screen.getByTestId('dedup-empty-strong')).toBeTruthy();
    expect(screen.getByTestId('dedup-empty-review')).toBeTruthy();
  });
});
