// Idempotent add-only family event backfill script (v380, ADR 0011
// dual-read phase).
//
// Source: FamilyRelationship type 'spouse' + maritalStatus of both members
// (ever-married rule mirroring exportGedcom70.ts: married|widowed|divorced).
// Goal  : LifeEvent eventType MARRIAGE/DIVORCE linking two members
//         through memberId + partnerMemberId. Without dates: the
//         FamilyMember model does not store marriage dates (limitation
//         documented in exportGedcom70.ts), so there is nothing that
//         could be backfilled into PartialDate.
//
// Usage:
//   DATABASE_URL="file:./prisma/dev.db" npx tsx scripts/backfill-family-events.ts --dry-run
//   DATABASE_URL="file:./prisma/dev.db" npx tsx scripts/backfill-family-events.ts
//
// Idempotent: before writing, the script reads existing MARRIAGE/DIVORCE
// LifeEvents and builds the canonical key "smallId|largeId|TYPE"
// from memberId + partnerMemberId in both directions; couples that already
// have a related event are skipped (reason already-exists), so re-running
// it any number of times yields the same result (add-only, no update
// or delete). Pure planning lives in
// src/lib/gedcom/backfillFamilyPlan.ts (buildBackfillFamilyPlan,
// coupleKeyOf); this file only does database I/O and reporting.

import { prisma } from '../server/db'
import {
  buildBackfillFamilyPlan,
  coupleKeyOf,
  type BackfillFamilyCoupleInput,
} from '../src/lib/gedcom/backfillFamilyPlan'

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run')

  const relationships = await prisma.familyRelationship.findMany({
    where: { type: 'spouse' },
    select: { treeId: true, memberId: true, relatedId: true },
    orderBy: { createdAt: 'asc' },
  })

  const memberIds = new Set<string>()
  for (const rel of relationships) {
    memberIds.add(rel.memberId)
    memberIds.add(rel.relatedId)
  }
  const members = await prisma.familyMember.findMany({
    where: { id: { in: [...memberIds] } },
    select: { id: true, maritalStatus: true },
  })
  const statusById = new Map(members.map((m) => [m.id, m.maritalStatus]))

  // Existing keys in both directions: a MARRIAGE/DIVORCE LifeEvent row
  // enters the canonical key no matter which way (memberId, partnerMemberId)
  // points.
  const existingEvents = await prisma.lifeEvent.findMany({
    where: { eventType: { in: ['MARRIAGE', 'DIVORCE'] }, partnerMemberId: { not: null } },
    select: { memberId: true, partnerMemberId: true, eventType: true },
  })
  const existingKeys = existingEvents.map((e) =>
    `${coupleKeyOf(e.memberId, e.partnerMemberId as string)}|${e.eventType}`,
  )

  const inputs: BackfillFamilyCoupleInput[] = relationships.map((rel) => ({
    treeId: rel.treeId,
    memberAId: rel.memberId,
    memberBId: rel.relatedId,
    statusA: statusById.get(rel.memberId) ?? 'single',
    statusB: statusById.get(rel.relatedId) ?? 'single',
    existingEventKeys: existingKeys,
  }))
  const plan = buildBackfillFamilyPlan(inputs)

  const marriageActions = plan.actions.filter((a) => a.eventType === 'MARRIAGE').length
  const divorceActions = plan.actions.length - marriageActions
  const skipExists = plan.skips.filter((s) => s.reason === 'already-exists').length
  const skipEmpty = plan.skips.length - skipExists

  console.log(`Spouse relationships read   : ${relationships.length}`)
  console.log(`Planned LifeEvent creation  : ${plan.actions.length} (MARRIAGE ${marriageActions}, DIVORCE ${divorceActions})`)
  console.log(`Skip already present (idempotent) : ${skipExists}`)
  console.log(`Skip empty source           : ${skipEmpty}`)
  console.log('Planned examples (max 5):')
  for (const action of plan.actions.slice(0, 5)) {
    console.log(`  tree=${action.treeId} | ${action.memberId} + ${action.partnerMemberId} | ${action.eventType}`)
  }

  if (dryRun) {
    console.log('Dry-run: nothing written to the database.')
    return
  }

  let created = 0
  for (const action of plan.actions) {
    await prisma.lifeEvent.create({
      data: {
        treeId: action.treeId,
        memberId: action.memberId,
        partnerMemberId: action.partnerMemberId,
        eventType: action.eventType,
      },
    })
    created += 1
  }
  console.log(`Done: ${created} family LifeEvents created. No existing data was modified.`)
}

main().catch((error: unknown) => {
  console.error('Family backfill failed:', error)
  process.exit(1)
})
