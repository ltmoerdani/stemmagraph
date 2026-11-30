// Family event backfill planner, pure with no DB (v380, ADR 0011
// dual-read phase, S1F2-B continuation).
//
// The script scripts/backfill-family-events.ts reads FamilyRelationship,
// FamilyMember, and LifeEvent through PrismaClient, then hands the decision
// to this module: which couples need a new MARRIAGE/DIVORCE LifeEvent, and
// which PartialDate columns must be created. This module does NOT touch the
// database, files, or the environment, so it is safe to re-run and easy to
// test (full idempotency lives in the script: add-only, skip what exists).
//
// Planning rules per couple (source: FamilyRelationship of type 'spouse'):
//   1. Direction normalization: couples A-B and B-A are ONE couple; the
//      canonical order uses the smaller memberId first (the coupleKey
//      pattern from exportGedcom70.ts).
//   2. The couple already has a MARRIAGE LifeEvent with the same partner
//      (memberId + partnerMemberId, both directions) -> skip 'already-exists'
//      (this is the idempotency key across runs).
//   3. Empty status source: neither member is married/widowed/divorced ->
//      skip 'empty-source' (there is nothing to backfill; never invent a
//      marriage status). Status follows the exportGedcom70.ts rule:
//      married/widowed/divorced means ever married, and only divorced
//      triggers a DIVORCE slot.
//   4. Otherwise -> one MARRIAGE action (and DIVORCE when either is
//      divorced) with date null (the FamilyMember model does not store the
//      marriage date; see the exportGedcom70 MARR/DIV documentation).
//
// The script is add-only: no updates or deletes. The existing BIRTH/DEATH
// backfill behaviour in src/lib/gedcom/backfillPlan.ts is NOT touched at
// all.

/** Family eventType created by the v380 family backfill. */
export const BACKFILL_FAMILY_EVENT_TYPES = ['MARRIAGE', 'DIVORCE'] as const

export type BackfillFamilyEventType = (typeof BACKFILL_FAMILY_EVENT_TYPES)[number]

/** Minimum couple data required by the planner. */
export interface BackfillFamilyCoupleInput {
  treeId: string
  /** The couple's two member ids, order free (normalized here). */
  memberAId: string
  memberBId: string
  /** maritalStatus of memberA (ever-married rule: married|widowed|divorced). */
  statusA: string
  /** maritalStatus memberB. */
  statusB: string
  /**
   * Couple keys (both directions) that already have the relevant eventType;
   * from the LifeEvent table. Key "smallerId|largerId" as used by the plan.
   */
  existingEventKeys?: readonly string[]
}

/** One family event write action; date null, the model does not store it. */
export interface BackfillFamilyAction {
  treeId: string
  memberId: string
  partnerMemberId: string
  eventType: BackfillFamilyEventType
  /**
   * Always null in this phase: FamilyMember does not store the marriage or
   * divorce date (a model limitation documented in exportGedcom70.ts), so
   * there is nothing to parse.
   */
  date: null
}

/** One slot that was not written, along with its reason. */
export interface BackfillFamilySkip {
  treeId: string
  memberId: string
  partnerMemberId: string
  eventType: BackfillFamilyEventType
  reason: 'already-exists' | 'empty-source'
}

/** Planning result; the script writes actions, skips are for reporting only. */
export interface BackfillFamilyPlan {
  actions: BackfillFamilyAction[]
  skips: BackfillFamilySkip[]
}

/** Statuses treated as ever married, following the exportGedcom70.ts pattern. */
export const EVER_MARRIED_STATUSES = ['married', 'widowed', 'divorced'] as const

/** Status that triggers a DIVORCE slot. */
export const DIVORCED_STATUS = 'divorced'

/** Canonical couple key: smaller id first, separated by a pipe. */
export function coupleKeyOf(memberAId: string, memberBId: string): string {
  return memberAId < memberBId
    ? `${memberAId}|${memberBId}`
    : `${memberBId}|${memberAId}`
}

function isEverMarried(statusA: string, statusB: string): boolean {
  return (
    (EVER_MARRIED_STATUSES as readonly string[]).includes(statusA) ||
    (EVER_MARRIED_STATUSES as readonly string[]).includes(statusB)
  )
}

function isDivorced(statusA: string, statusB: string): boolean {
  return statusA === DIVORCED_STATUS || statusB === DIVORCED_STATUS
}

/**
 * Builds the family backfill plan from a list of couples. Pure: no DB, no
 * I/O, deterministic for the same input. Output order follows input order;
 * a duplicate couple (A-B and B-A) is deduplicated to one entry, first one
 * wins.
 */
export function buildBackfillFamilyPlan(
  couples: readonly BackfillFamilyCoupleInput[],
): BackfillFamilyPlan {
  const actions: BackfillFamilyAction[] = []
  const skips: BackfillFamilySkip[] = []
  const seen = new Set<string>()

  for (const couple of couples) {
    const key = coupleKeyOf(couple.memberAId, couple.memberBId)

    // Direction dedup: A-B and B-A are one couple, process once.
    if (seen.has(key)) continue
    seen.add(key)

    const [memberId, partnerMemberId] = key.split('|')

    // MARRIAGE slot: skip when a MARRIAGE event already exists for this
    // couple (both directions are normalized when the script builds keys).
    if ((couple.existingEventKeys ?? []).includes(`${key}|MARRIAGE`)) {
      skips.push({
        treeId: couple.treeId,
        memberId,
        partnerMemberId,
        eventType: 'MARRIAGE',
        reason: 'already-exists',
      })
    } else if (!isEverMarried(couple.statusA, couple.statusB)) {
      // No evidence of marriage in maritalStatus: never invent one.
      skips.push({
        treeId: couple.treeId,
        memberId,
        partnerMemberId,
        eventType: 'MARRIAGE',
        reason: 'empty-source',
      })
    } else {
      actions.push({
        treeId: couple.treeId,
        memberId,
        partnerMemberId,
        eventType: 'MARRIAGE',
        date: null,
      })
    }

    // DIVORCE slot: only when a divorced status is present.
    if (isDivorced(couple.statusA, couple.statusB)) {
      if ((couple.existingEventKeys ?? []).includes(`${key}|DIVORCE`)) {
        skips.push({
          treeId: couple.treeId,
          memberId,
          partnerMemberId,
          eventType: 'DIVORCE',
          reason: 'already-exists',
        })
      } else {
        actions.push({
          treeId: couple.treeId,
          memberId,
          partnerMemberId,
          eventType: 'DIVORCE',
          date: null,
        })
      }
    }
  }

  return { actions, skips }
}
