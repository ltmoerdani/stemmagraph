/**
 * Two-column dedup review panel (exact pattern of v140-ii KinshipPanel).
 * Pure presentational component: all data arrives through props, with no
 * store, API, or server-side import. It never executes a merge; the reviewer
 * decision is reported upwards through the onDecision callback.
 *
 * Zoning uses buildDedupReviewList:
 * - STRONG zone: score >= STRONG_THRESHOLD (80)
 * - REVIEW zone: REVIEW_MIN_SCORE (60) through 79
 * - below 60: ignored
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import type { DedupCandidate } from '../../lib/genealogy/dedup-detect';
import {
  buildDedupReviewList,
  reviewQueueSummary,
  type ReviewerDecision,
} from '../../lib/genealogy/dedup-review-list';

export type DedupReviewLocale = 'id' | 'en';

interface DedupReviewPanelProps {
  candidates: DedupCandidate[];
  onDecision: (pairId: string, decision: ReviewerDecision) => void;
  locale: DedupReviewLocale;
}

/** Signature of the locale-fixed translator used by the subcomponents. */
type FixedTranslate = (key: string) => string;

/**
 * Locale-fixed translator for the `locale` prop (not the active UI language),
 * so the panel renders the language its caller explicitly asked for. Copy
 * lives in the locale JSON only, keeping one source of truth. i18n stubs that
 * expose only `language` (some test harnesses) fall back to the raw keys
 * instead of throwing.
 */
function useFixedTranslate(locale: DedupReviewLocale): FixedTranslate {
  const { i18n } = useTranslation();
  const getFixedT = (i18n as unknown as { getFixedT?: (lng: string, ns: string) => unknown } | undefined)
    ?.getFixedT;
  const fixed = typeof getFixedT === 'function' ? getFixedT.call(i18n, locale, 'common') : undefined;
  return typeof fixed === 'function' ? (fixed as FixedTranslate) : (key: string) => key;
}

/** Deterministic pair identity: idA < idB lexically (detector output). */
function dedupPairId(candidate: DedupCandidate): string {
  return candidate.idA + '::' + candidate.idB;
}

/** Decision value -> locale key carrying its label. */
const DECISION_KEYS: Record<ReviewerDecision, string> = {
  ACCEPT: 'dedupReview.decision.accept',
  REJECT: 'dedupReview.decision.reject',
  SKIP: 'dedupReview.decision.skip',
};

/** Reason code -> locale key carrying its label. */
const REASON_KEYS: Record<string, string> = {
  SAME_FIRST_NAME: 'dedupReview.reason.sameFirstName',
  SAME_LAST_NAME: 'dedupReview.reason.sameLastName',
  SAME_BIRTH_YEAR: 'dedupReview.reason.sameBirthYear',
};

function reasonLabel(reason: string, t: FixedTranslate): string {
  const key = REASON_KEYS[reason];
  return key ? t(key) : reason;
}

interface CandidateColumnsProps {
  candidate: DedupCandidate;
  locale: DedupReviewLocale;
}

/** Two comparison columns for one pair: left idA, right idB. */
const CandidateColumns: React.FC<CandidateColumnsProps> = ({ candidate, locale }) => {
  const t = useFixedTranslate(locale);

  return (
    <div className="dedup-candidate-columns">
      <div className="dedup-column" data-testid={`dedup-col-${candidate.idA}`}>
        <span className="dedup-name">{candidate.idA}</span>
      </div>
      <div className="dedup-column" data-testid={`dedup-col-${candidate.idB}`}>
        <span className="dedup-name">{candidate.idB}</span>
      </div>
      <div className="dedup-meta">
        <span className="dedup-score">
          {t('dedupReview.score')}: {candidate.score}
        </span>
        <ul className="dedup-reasons">
          {candidate.reasons.map((reason) => (
            <li key={reason} className="dedup-reason">
              {reasonLabel(reason, t)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

interface CandidateRowProps {
  candidate: DedupCandidate;
  locale: DedupReviewLocale;
  onDecision: (pairId: string, decision: ReviewerDecision) => void;
}

/** One candidate row: two columns plus three decision buttons. */
const CandidateRow: React.FC<CandidateRowProps> = ({ candidate, locale, onDecision }) => {
  const t = useFixedTranslate(locale);
  const pairId = dedupPairId(candidate);
  const decisions: ReviewerDecision[] = ['ACCEPT', 'REJECT', 'SKIP'];

  return (
    <li className="dedup-candidate" data-testid={`dedup-pair-${pairId}`}>
      <CandidateColumns candidate={candidate} locale={locale} />
      <div className="dedup-actions">
        {decisions.map((decision) => (
          <button
            key={decision}
            type="button"
            data-testid={`dedup-${decision.toLowerCase()}-${pairId}`}
            onClick={() => onDecision(pairId, decision)}
          >
            {t(DECISION_KEYS[decision])}
          </button>
        ))}
      </div>
    </li>
  );
};

/**
 * Dedup review panel: two sections (strong, review), each candidate with two
 * comparison columns plus three decisions per pair.
 */
export const DedupReviewPanel: React.FC<DedupReviewPanelProps> = ({
  candidates,
  onDecision,
  locale,
}) => {
  const t = useFixedTranslate(locale);
  const list = buildDedupReviewList(candidates);
  const summary = reviewQueueSummary(list);

  return (
    <section aria-label="dedup-review" className="dedup-review-panel">
      <p className="dedup-summary" data-testid="dedup-summary">
        {summary.strongCount} {t('dedupReview.summary.strong')}, {summary.reviewCount}{' '}
        {t('dedupReview.summary.review')}
      </p>

      <section aria-label="dedup-strong">
        <h3>{t('dedupReview.section.strong')}</h3>
        {list.strong.length === 0 ? (
          <p className="dedup-empty" data-testid="dedup-empty-strong">
            {t('dedupReview.empty.strong')}
          </p>
        ) : (
          <ul className="dedup-list">
            {list.strong.map((candidate) => (
              <CandidateRow
                key={dedupPairId(candidate)}
                candidate={candidate}
                locale={locale}
                onDecision={onDecision}
              />
            ))}
          </ul>
        )}
      </section>

      <section aria-label="dedup-review-zone">
        <h3>{t('dedupReview.section.review')}</h3>
        {list.review.length === 0 ? (
          <p className="dedup-empty" data-testid="dedup-empty-review">
            {t('dedupReview.empty.review')}
          </p>
        ) : (
          <ul className="dedup-list">
            {list.review.map((candidate) => (
              <CandidateRow
                key={dedupPairId(candidate)}
                candidate={candidate}
                locale={locale}
                onDecision={onDecision}
              />
            ))}
          </ul>
        )}
      </section>
    </section>
  );
};
