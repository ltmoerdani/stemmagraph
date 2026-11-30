/**
 * Detect possible duplicate family members at entry time (pure, no I/O).
 * Stemmagraph v388: duplicate warning before saving a new member.
 *
 * Compares one prospective member against existing members and returns
 * potential duplicate candidates with a composite score 0..100 (threshold 60).
 *
 * Scoring signals:
 * - Exact name (raw trim): +65
 * - Same normalized name (lowercase, trim, collapsed spaces): +60
 * - Normalized Levenshtein of the name (ratio >= 0.6): +0..40 (round(ratio*40))
 * - Same marga: +20
 * - Same birth year (first 4 digits of YYYY-MM-DD): +15
 * - Overlapping birth-year range (at most 5 years apart): +15
 * - Same gender and not U: +10
 * - Same nickname exact/normalized: +25
 *
 * GUARDRAIL: when the only match is name similarity (no exact, no normalized)
 * on a short name (length <= 4 characters or containing a dotted initial token
 * such as A.) WITHOUT a secondary signal (same marga or matching/overlapping
 * birth year), the pair is blocked (score 0). A dotted initial token does not
 * count as a full token match. Deterministic.
 */

export interface DuplicateCandidate {
  memberId: string;
  score: number;
  reasons: string[];
}

export interface CandidateInput {
  name: string;
  nickname?: string | null;
  marga?: string | null;
  birthDate?: string | null;
  gender?: string | null;
}

export interface ExistingMember {
  id: string;
  name: string;
  nickname?: string | null;
  marga?: string | null;
  birthDate?: string | null;
  gender?: string | null;
}

export const DUPLICATE_THRESHOLD = 60;

export function findDuplicateCandidates(
  candidate: CandidateInput,
  existing: ExistingMember[],
): DuplicateCandidate[] {
  const results: DuplicateCandidate[] = [];
  if (!existing || existing.length === 0) {
    return results;
  }

  for (const member of existing) {
    const { score, reasons } = scorePair(candidate, member);
    if (score >= DUPLICATE_THRESHOLD) {
      results.push({ memberId: member.id, score, reasons });
    }
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.memberId.localeCompare(b.memberId);
  });

  return results;
}

/** Normalize a name: trim, lowercase, collapse repeated spaces into one. */
function normalizeName(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Dotted initial token, e.g. A. or B. */
function isDottedInitialToken(token: string): boolean {
  return /^[a-z]\.$/.test(token);
}

/** Short name: length <= 4 characters or contains a dotted initial token. */
function isShortOrInitialForm(name: string): boolean {
  if (name.length <= 4) return true;
  return name.split(' ').some((token) => isDottedInitialToken(token));
}

/** Take the first 4 digits of a YYYY-MM-DD date; null when absent. */
function extractBirthYear(birthDate: string | null | undefined): string | null {
  if (!birthDate) return null;
  const match = birthDate.match(/^\d{4}/);
  return match ? match[0] : null;
}

/** Levenshtein distance, two-row DP, own implementation with no dependency. */
function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    const curr = new Array(b.length + 1);
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const del = curr[j - 1] + 1;
      const ins = prev[j] + 1;
      const sub = prev[j - 1] + cost;
      curr[j] = Math.min(del, ins, sub);
    }
    prev = curr;
  }

  return prev[b.length];
}

/** Similarity ratio 1 - distance/max length. */
function levenshteinRatio(a: string, b: string): number {
  if (a.length === 0 || b.length === 0) return 0;
  return 1 - levenshteinDistance(a, b) / Math.max(a.length, b.length);
}

function scorePair(
  candidate: CandidateInput,
  member: ExistingMember,
): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];

  const candName = normalizeName(candidate.name);
  const memName = normalizeName(member.name);
  const hasName = candName.length > 0 && memName.length > 0;

  let hasExactName = false;
  let hasNormalizedMatch = false;
  let fuzzyPoints = 0;

  // Exact name (raw after trim only, case sensitive).
  const candRaw = (candidate.name ?? '').trim();
  const memRaw = (member.name ?? '').trim();
  if (hasName && candRaw === memRaw) {
    score += 65;
    reasons.push('EXACT_NAME');
    hasExactName = true;
  }

  // Same normalized name (different capitalization or spacing).
  if (!hasExactName && hasName && candName === memName) {
    score += 60;
    reasons.push('NORMALIZED_NAME');
    hasNormalizedMatch = true;
  }

  // Levenshtein only when not already exact or normalized.
  if (!hasExactName && !hasNormalizedMatch && hasName) {
    const ratio = levenshteinRatio(candName, memName);
    if (ratio >= 0.6) {
      fuzzyPoints = Math.round(ratio * 40);
      score += fuzzyPoints;
      reasons.push('FUZZY_NAME');
    }
  }

  // Secondary signal: same marga.
  let hasSecondary = false;
  const candMarga = normalizeName(candidate.marga);
  const memMarga = normalizeName(member.marga);
  if (candMarga.length > 0 && memMarga.length > 0 && candMarga === memMarga) {
    score += 20;
    reasons.push('SAME_MARGA');
    hasSecondary = true;
  }

  // Secondary signal: same birth year or overlapping range.
  const candYear = extractBirthYear(candidate.birthDate);
  const memYear = extractBirthYear(member.birthDate);
  if (candYear !== null && memYear !== null) {
    if (candYear === memYear) {
      score += 15;
      reasons.push('SAME_BIRTH_YEAR');
      hasSecondary = true;
    } else if (Math.abs(Number(candYear) - Number(memYear)) <= 5) {
      score += 15;
      reasons.push('BIRTH_YEAR_OVERLAP');
      hasSecondary = true;
    }
  }

  // Same gender and not U.
  const candGender = (candidate.gender ?? '').trim().toUpperCase();
  const memGender = (member.gender ?? '').trim().toUpperCase();
  if (candGender.length > 0 && candGender === memGender && candGender !== 'U') {
    score += 10;
    reasons.push('SAME_GENDER');
  }

  // Nickname same exact/normalized.
  const candNick = normalizeName(candidate.nickname);
  const memNick = normalizeName(member.nickname);
  if (candNick.length > 0 && memNick.length > 0 && candNick === memNick) {
    score += 25;
    reasons.push('SAME_NICKNAME');
  }

  // GUARDRAIL: fuzzy only on a short name/initial with no secondary signal.
  const shortOrInitial = isShortOrInitialForm(candName) || isShortOrInitialForm(memName);
  if (
    fuzzyPoints > 0 &&
    !hasExactName &&
    !hasNormalizedMatch &&
    shortOrInitial &&
    !hasSecondary
  ) {
    return { score: 0, reasons: [] };
  }

  return { score: Math.min(score, 100), reasons };
}
