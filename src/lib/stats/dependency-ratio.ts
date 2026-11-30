/**
 * Dependency ratio UN (v278 phase i): pure module for the standard dependency
 * ratio over living member data, pillar 2 of VISION-stemmagraph. No server/
 * imports, no prisma, no fetch, no network: a pure transformation of the
 * member array into one number or null.
 *
 * World Bank indicators SP.POP.DPND and SP.POP.DPND.OL formula (official
 * metadata verified 17 Oct 2026, UN Population Division WPP data source): 100
 * x (population 0-14 + population 65+) / population 15-64.
 *
 * The implementation calls computeAgeGroupsPBB from age-groups.ts (v269) so
 * the UN bucket logic is not duplicated in this module.
 *
 * Output semantics:
 *   The result is rounded to 1 decimal (avgLifespanYears pattern v267). A
 *   working-age population 15-64 of ZERO returns null: an empty tree or a
 *   tree without adults is not the number 0 (null-guard pattern v267). The
 *   result is never negative because every group is non-negative.
 *
 * Deterministic: no randomness, no hidden clock on the data path (now is
 * explicit when injected), input order does not change the result.
 */

import { computeAgeGroupsPBB, type AgeGroupKey, type AgeGroupsMember } from './age-groups'

export type DependencyRatioMember = AgeGroupsMember

export function computeDependencyRatio(
  members: DependencyRatioMember[],
  now: Date = new Date(),
): number | null {
  const groups: Record<AgeGroupKey, number> = computeAgeGroupsPBB(members, now)
  const dependents = groups['children-0-14'] + groups['seniors-65+']
  const workingAge = groups['adults-15-64']
  if (workingAge === 0) return null
  return Math.round((dependents / workingAge) * 1000) / 10
}
