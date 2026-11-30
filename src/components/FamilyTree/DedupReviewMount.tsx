/**
 * Mount DedupReviewPanel into the family store (GOAL v148-i).
 * Exactly the KinshipPanelMount pattern (v141-i): member data from useFamilyStore,
 * dedup candidates computed via findDuplicatePairs in a useMemo (pure,
 * REVIEW_MIN_SCORE threshold 60 so the strong zone and the review zone both
 * render). toDedupPerson borrows the MemberEditModal pattern (name split on the
 * first space, birth date passed through as-is).
 * Reviewer decisions are communicated to the caller via the onDecision prop;
 * the mount never executes a merge itself (ADR 0009 change review).
 * Pure UI: no server/prisma/API import, no side effects.
 */

import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useFamilyStore } from '../../store/familyStore';
import type { FamilyMember } from '../../types/family';
import {
  findDuplicatePairs,
  type DedupCandidate,
  type DedupPersonInput,
} from '../../lib/genealogy/dedup-detect';
import {
  REVIEW_MIN_SCORE,
  type ReviewerDecision,
} from '../../lib/genealogy/dedup-review-list';
import { DedupReviewPanel, type DedupReviewLocale } from './DedupReviewPanel';

interface DedupReviewMountProps {
  onDecision: (pairId: string, decision: ReviewerDecision) => void;
}

function toDedupPerson(member: FamilyMember): DedupPersonInput {
  const parts = member.name.trim().split(/\s+/);
  const firstName = parts[0] ?? '';
  const lastName = parts.slice(1).join(' ');
  return {
    id: member.id,
    firstName: firstName === '' ? undefined : firstName,
    lastName: lastName === '' ? undefined : lastName,
    birthDate: member.birthDate ? member.birthDate : undefined,
    birthPlace: member.birthPlace ? member.birthPlace : undefined,
    gender: member.gender,
  };
}

export const DedupReviewMount: React.FC<DedupReviewMountProps> = ({ onDecision }) => {
  const { i18n } = useTranslation();
  const locale: DedupReviewLocale = i18n.language?.startsWith('en') ? 'en' : 'id';
  const members = useFamilyStore((s) => s.members);

  const candidates: DedupCandidate[] = useMemo(
    () => findDuplicatePairs(members.map(toDedupPerson), { threshold: REVIEW_MIN_SCORE }),
    [members],
  );

  return <DedupReviewPanel candidates={candidates} onDecision={onDecision} locale={locale} />;
};
