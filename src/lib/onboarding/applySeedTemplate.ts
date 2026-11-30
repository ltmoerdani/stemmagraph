/**
 * applySeedTemplate (GOAL v154 continuation): consumes onboarding seed template data.
 *
 * Orchestration module without React: it receives an adapter + treeId + template, then
 * writes the sample members and relationships to storage through the adapter. Contract:
 * - Insert order follows the order of `persons` in the template.
 * - Seed gender (M/F/X/U) is mapped to the `CreateMemberInput['gender']` union
 *   (male|female|other), the same as `seedToMemberInputs` in seedTemplates.
 * - Generation is computed deterministically from the seed graph: root = 1,
 *   child = max(parent generation) + 1.
 * - `birthDate` IS FILLED from the generation, not left to the server default.
 *   The `birthDate` column is a required DateTime; when its key is not sent,
 *   Prisma uses `now()` so every sample member is 0 years old
 *   and pollutes the age statistics. The value is deterministic sample data
 *   (not random data): generation 1 = 1940-01-01, each child generation +25
 *   years (`seedBirthDateForGeneration`). The UI marks the onboarding result
 *   as a template, so this date is never claimed as a fact.
 * - Parent relationships use the (parent, child) direction following the convention
 *   of `familyStore.addMemberWithRelationship` and the hydrateMembers reader that
 *   only understands `type: 'parent'` with memberId = the parent.
 * - Spouse dedupe per sorted id pair: exactly one `spouse` edge.
 * - A single failure does not fail the rest; messages are collected in `failures`
 *   so a half-filled tree can still be used by the user.
 * - Best-effort idempotency: members whose name already exists in the tree are skipped, and
 *   relationships are only created when at least one end is a new member in this run
 *   (a second run on the same tree adds no rows at all).
 */
import type { CreateMemberInput, FamilyMemberRecord, MemberRelationship } from '../adapters/types';
import type { SeedPerson, SeedTemplate } from './seedTemplates';

/**
 * Minimal adapter surface required by this module. `DataAdapter` satisfies
 * this contract structurally, and a fake adapter in tests only needs to provide
 * these three methods.
 */
export interface SeedAdapter {
  listMembers(treeId: string): Promise<Array<Pick<FamilyMemberRecord, 'id' | 'name'>>>;
  createMember(treeId: string, input: CreateMemberInput): Promise<Pick<FamilyMemberRecord, 'id'>>;
  createRelationship(
    treeId: string,
    memberId: string,
    relatedId: string,
    type: MemberRelationship['type'],
  ): Promise<unknown>;
}

export interface ApplySeedTemplateInput {
  adapter: SeedAdapter;
  treeId: string;
  template: SeedTemplate;
}

export interface ApplySeedTemplateSummary {
  membersCreated: number;
  relationshipsCreated: number;
  failures: string[];
}

/** Map the seed gender to the application member gender union. */
export function mapSeedGender(gender: SeedPerson['gender']): CreateMemberInput['gender'] {
  if (gender === 'M') return 'male';
  if (gender === 'F') return 'female';
  return 'other';
}

/** Sample birth year for generation 1 (template data, not real data). */
export const SEED_BIRTH_YEAR_BASE = 1940;

/** Sample inter-generation gap in years (one generation is about 25 years). */
export const SEED_GENERATION_SPAN_YEARS = 25;

/**
 * Deterministic sample birth date derived from the generation number.
 *
 * Used instead of the server `now()` default: generation 1 = 1940-01-01,
 * each subsequent generation +25 years (generation 2 = 1965, 3 = 1990, and so on).
 * Nonsensical values (NaN, <1) are treated as generation 1 so this function
 * never throws and never produces an impossible year.
 */
export function seedBirthDateForGeneration(generation: number): string {
  const safeGeneration =
    Number.isFinite(generation) && generation >= 1 ? Math.floor(generation) : 1;
  const year = SEED_BIRTH_YEAR_BASE + (safeGeneration - 1) * SEED_GENERATION_SPAN_YEARS;
  return `${year}-01-01`;
}

/**
 * Compute each person's generation from the `parentLinks` graph. A root (no parents) = 1,
 * a child = max(parent generation) + 1. Unknown persons or cycles are treated as
 * roots so this function never throws.
 */
export function computeSeedGenerations(template: SeedTemplate): Map<string, number> {
  const byId = new Map(template.persons.map((p) => [p.id, p]));
  const generations = new Map<string, number>();
  const visiting = new Set<string>();

  const resolve = (id: string): number => {
    const cached = generations.get(id);
    if (cached !== undefined) return cached;
    const person = byId.get(id);
    // Unknown id or a cycle: stop the recursion without throwing.
    if (!person || visiting.has(id)) return 1;

    visiting.add(id);
    let generation = 1;
    for (const parentId of person.parentLinks) {
      const parentGeneration = resolve(parentId);
      if (parentGeneration + 1 > generation) generation = parentGeneration + 1;
    }
    visiting.delete(id);

    generations.set(id, generation);
    return generation;
  };

  for (const person of template.persons) resolve(person.id);
  return generations;
}

/** Name key for idempotent matching (trim + lowercase, best effort). */
function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

/** Collapse any error message into one short line for `failures`. */
function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

/**
 * Write one seed template into an already created tree.
 *
 * Never throws: per-member/relationship failures are recorded in `failures`
 * and processing continues with the next entry.
 */
export async function applySeedTemplate({
  adapter,
  treeId,
  template,
}: ApplySeedTemplateInput): Promise<ApplySeedTemplateSummary> {
  const failures: string[] = [];
  const generations = computeSeedGenerations(template);
  // seedId → real id from createMember (or an existing member id whose name matches).
  const realIds = new Map<string, string>();
  // Members actually created in this run; used as the edge requirement.
  const createdThisRun = new Set<string>();

  let membersCreated = 0;
  let relationshipsCreated = 0;

  // Name → id index for the idempotency guard. If the list cannot be read, the seed
  // still runs (the failure is recorded as a warning, not a blocker).
  const existingByName = new Map<string, string>();
  try {
    const existing = await adapter.listMembers(treeId);
    for (const member of existing) existingByName.set(nameKey(member.name), member.id);
  } catch (error) {
    failures.push(`member list could not be read: ${describeError(error)}`);
  }

  // ── Phase 1: members, in persons order ──────────────────────
  for (const person of template.persons) {
    const existingId = existingByName.get(nameKey(person.nama));
    if (existingId) {
      realIds.set(person.id, existingId);
      continue;
    }

    try {
      const generation = generations.get(person.id) ?? 1;
      const record = await adapter.createMember(treeId, {
        name: person.nama,
        gender: mapSeedGender(person.gender),
        // Sample birth date: derived from the generation (see the contract
        // note at the top of the file), so it does not fall back to the now() default.
        birthDate: seedBirthDateForGeneration(generation),
        isAlive: true,
        generation,
        maritalStatus: 'single',
      });
      realIds.set(person.id, record.id);
      existingByName.set(nameKey(person.nama), record.id);
      createdThisRun.add(person.id);
      membersCreated += 1;
    } catch (error) {
      failures.push(`failed to create member ${person.nama}: ${describeError(error)}`);
    }
  }

  /** An edge is only created when at least one end is new in this run. */
  const touchesNewMember = (a: string, b: string): boolean =>
    createdThisRun.has(a) || createdThisRun.has(b);

  // ── Phase 2: parent relationships (parent, child) ──────────────
  // Dedupe per seed pair so duplicate parentLinks do not yield duplicate edges.
  const parentEdges = new Map<string, { parentSeedId: string; childSeedId: string }>();
  for (const person of template.persons) {
    for (const parentSeedId of person.parentLinks) {
      parentEdges.set(`${parentSeedId}->${person.id}`, { parentSeedId, childSeedId: person.id });
    }
  }

  for (const edge of parentEdges.values()) {
    const parentRealId = realIds.get(edge.parentSeedId);
    const childRealId = realIds.get(edge.childSeedId);
    // An end that failed to be created is skipped without adding a second failure.
    if (!parentRealId || !childRealId) continue;
    if (!touchesNewMember(edge.parentSeedId, edge.childSeedId)) continue;

    try {
      await adapter.createRelationship(treeId, parentRealId, childRealId, 'parent');
      relationshipsCreated += 1;
    } catch (error) {
      failures.push(
        `failed to create parent relationship ${edge.parentSeedId}->${edge.childSeedId}: ${describeError(error)}`,
      );
    }
  }

  // ── Phase 3: spouse relationships, one edge per pair ──────
  // A pair may be written in both directions in the template; a sorted id key normalizes it.
  const spousePairs = new Map<string, { aSeedId: string; bSeedId: string }>();
  for (const person of template.persons) {
    if (!person.pasangan || person.pasangan === person.id) continue;
    const [aSeedId, bSeedId] = [person.id, person.pasangan].sort();
    spousePairs.set(`${aSeedId}|${bSeedId}`, { aSeedId, bSeedId });
  }

  for (const pair of spousePairs.values()) {
    const aRealId = realIds.get(pair.aSeedId);
    const bRealId = realIds.get(pair.bSeedId);
    if (!aRealId || !bRealId) continue;
    if (!touchesNewMember(pair.aSeedId, pair.bSeedId)) continue;

    try {
      await adapter.createRelationship(treeId, aRealId, bRealId, 'spouse');
      relationshipsCreated += 1;
    } catch (error) {
      failures.push(
        `failed to create spouse relationship ${pair.aSeedId}-${pair.bSeedId}: ${describeError(error)}`,
      );
    }
  }

  return { membersCreated, relationshipsCreated, failures };
}
