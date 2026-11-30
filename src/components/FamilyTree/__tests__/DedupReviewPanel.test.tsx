/**
 * @vitest-environment jsdom
 *
 * GOAL v147 phase ii: two-column dedup review panel.
 * A pure props-driven component, no store/API mock needed.
 * Zoning follows dedup-review-list: strong >= 80, review 60..79,
 * below 60 is ignored.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import type { DedupCandidate } from '../../../lib/genealogy/dedup-detect';
import { DedupReviewPanel } from '../DedupReviewPanel';
// The panel resolves its fixed-locale labels through i18n.getFixedT, so this
// test boots the real instance (both locales are bundled eagerly).
import '../../../lib/i18n';

afterEach(cleanup);

function candidate(
  idA: string,
  idB: string,
  score: number,
  reasons: string[] = ['SAME_FIRST_NAME'],
): DedupCandidate {
  return { idA, idB, score, reasons };
}

const REVIEWER_DECISIONS = ['ACCEPT', 'REJECT', 'SKIP'] as const;

/** Decision button label parity: three decisions present in both languages. */
function expectDecisionButtons(pairId: string, locale: 'id' | 'en'): void {
  const labels: Record<(typeof REVIEWER_DECISIONS)[number], Record<'id' | 'en', string>> = {
    ACCEPT: { id: 'Terima', en: 'Accept' },
    REJECT: { id: 'Bukan orang sama', en: 'Not the same person' },
    SKIP: { id: 'Ragu', en: 'Unsure' },
  };
  for (const decision of REVIEWER_DECISIONS) {
    const button = screen.getByTestId('dedup-' + decision.toLowerCase() + '-' + pairId);
    expect(button.textContent).toBe(labels[decision][locale]);
  }
}

describe('DedupReviewPanel zoning', () => {
  it('a score 85 candidate lands in the strong zone, not the review zone', () => {
    render(
      <DedupReviewPanel
        candidates={[candidate('P1', 'P2', 85)]}
        onDecision={vi.fn()}
        locale="id"
      />,
    );
    expect(screen.getByTestId('dedup-pair-P1::P2').closest('section')).toBe(
      screen.getByLabelText('dedup-strong'),
    );
  });

  it('a score 70 candidate lands in the review zone, not the strong zone', () => {
    render(
      <DedupReviewPanel
        candidates={[candidate('P3', 'P4', 70)]}
        onDecision={vi.fn()}
        locale="id"
      />,
    );
    expect(screen.getByTestId('dedup-pair-P3::P4').closest('section')).toBe(
      screen.getByLabelText('dedup-review-zone'),
    );
  });

  it('a score 50 candidate is ignored: not rendered in any zone', () => {
    render(
      <DedupReviewPanel
        candidates={[candidate('P5', 'P6', 50)]}
        onDecision={vi.fn()}
        locale="id"
      />,
    );
    expect(screen.queryByTestId('dedup-pair-P5::P6')).toBeNull();
    expect(screen.getByTestId('dedup-empty-strong').textContent).toContain(
      'tidak ada kandidat kemiripan kuat',
    );
    expect(screen.getByTestId('dedup-empty-review').textContent).toContain(
      'tidak ada kandidat yang perlu ditinjau',
    );
  });

  it('boundary: score 79 in the review zone, score 80 in the strong zone', () => {
    render(
      <DedupReviewPanel
        candidates={[candidate('A1', 'B1', 79), candidate('A2', 'B2', 80)]}
        onDecision={vi.fn()}
        locale="id"
      />,
    );
    expect(screen.getByTestId('dedup-pair-A1::B1').closest('section')).toBe(
      screen.getByLabelText('dedup-review-zone'),
    );
    expect(screen.getByTestId('dedup-pair-A2::B2').closest('section')).toBe(
      screen.getByLabelText('dedup-strong'),
    );
  });
});

describe('DedupReviewPanel two-column render', () => {
  it('each pair renders the idA and idB columns plus the score', () => {
    render(
      <DedupReviewPanel
        candidates={[candidate('M1', 'M2', 90, ['SAME_FIRST_NAME', 'SAME_LAST_NAME'])]}
        onDecision={vi.fn()}
        locale="id"
      />,
    );
    expect(screen.getByTestId('dedup-col-M1').textContent).toContain('M1');
    expect(screen.getByTestId('dedup-col-M2').textContent).toContain('M2');
    expect(screen.getByTestId('dedup-pair-M1::M2').textContent).toContain('skor: 90');
  });

  it('candidate reasons render as the id zone text', () => {
    render(
      <DedupReviewPanel
        candidates={[
          candidate('M3', 'M4', 100, [
            'SAME_FIRST_NAME',
            'SAME_LAST_NAME',
            'SAME_BIRTH_YEAR',
          ]),
        ]}
        onDecision={vi.fn()}
        locale="id"
      />,
    );
    const row = screen.getByTestId('dedup-pair-M3::M4');
    expect(row.textContent).toContain('nama depan sama');
    expect(row.textContent).toContain('nama belakang sama');
    expect(row.textContent).toContain('tahun lahir sama');
  });
});

describe('DedupReviewPanel decisions', () => {
  it.each(REVIEWER_DECISIONS)(
    'clicking the %s button calls onDecision(pairId, %s)',
    (decision) => {
      const onDecision = vi.fn();
      render(
        <DedupReviewPanel
          candidates={[candidate('X1', 'X2', 85)]}
          onDecision={onDecision}
          locale="id"
        />,
      );
      fireEvent.click(
        screen.getByTestId('dedup-' + decision.toLowerCase() + '-X1::X2'),
      );
      expect(onDecision).toHaveBeenCalledTimes(1);
      expect(onDecision).toHaveBeenCalledWith('X1::X2', decision);
    },
  );
});

describe('DedupReviewPanel i18n and empty state', () => {
  it('bilingual empty state when candidates is empty (id)', () => {
    render(<DedupReviewPanel candidates={[]} onDecision={vi.fn()} locale="id" />);
    expect(screen.getByTestId('dedup-empty-strong').textContent).toBe(
      'tidak ada kandidat kemiripan kuat',
    );
    expect(screen.getByTestId('dedup-empty-review').textContent).toBe(
      'tidak ada kandidat yang perlu ditinjau',
    );
  });

  it('bilingual empty state when candidates is empty (en)', () => {
    render(<DedupReviewPanel candidates={[]} onDecision={vi.fn()} locale="en" />);
    expect(screen.getByTestId('dedup-empty-strong').textContent).toBe(
      'no strong similarity candidates',
    );
    expect(screen.getByTestId('dedup-empty-review').textContent).toBe(
      'no candidates need review',
    );
  });

  it('i18n label parity: zone headings and three decision buttons id vs en', () => {
    const { unmount } = render(
      <DedupReviewPanel
        candidates={[candidate('L1', 'L2', 65)]}
        onDecision={vi.fn()}
        locale="id"
      />,
    );
    expect(screen.getByText('Kemiripan kuat')).toBeTruthy();
    expect(screen.getByText('Perlu ditinjau')).toBeTruthy();
    expectDecisionButtons('L1::L2', 'id');
    unmount();

    render(
      <DedupReviewPanel
        candidates={[candidate('L1', 'L2', 65)]}
        onDecision={vi.fn()}
        locale="en"
      />,
    );
    expect(screen.getByText('Strong similarity')).toBeTruthy();
    expect(screen.getByText('Needs review')).toBeTruthy();
    expectDecisionButtons('L1::L2', 'en');
  });
});
