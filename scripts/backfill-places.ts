// Idempotent add-only place backfill script (ADR 0011 decision 3 phase 2,
// item S1F2-C). Mirrors scripts/backfill-genealogy.ts (S1F2-B).
//
// Source: FamilyMember.birthPlace (legacy text) for the BIRTH LifeEvent
//         of the related member.
// Goal  : Place (displayName = source spelling after whitespace cleanup,
//          normalizedName as the per-tree dedupe key)
//          + LifeEvent.placeId linked to the event.
//
// Usage:
//   DATABASE_URL="file:./prisma/dev.db" npx tsx scripts/backfill-places.ts            (dry-run, default)
//   DATABASE_URL="file:./prisma/dev.db" npx tsx scripts/backfill-places.ts --dry-run  (same as default)
//   DATABASE_URL="file:./prisma/dev.db" npx tsx scripts/backfill-places.ts --apply    (actually writes)
//
// Dry-run is the default: without any flag the script only prints the plan.
// Database writes only happen when the --apply flag is given.
//
// Idempotent: events that already have a placeId are skipped (reason
// already-linked); places are written via upsert on the unique key (treeId,
// normalizedName) and never overwrite the old displayName, so re-running it
// any number of times creates no duplicate place and changes no existing
// data. Pure planning lives in src/lib/gedcom/placeBackfillPlan.ts
// (buildPlaceBackfillPlan); this file only does database I/O and reporting.
// currentLocation is out of scope for this item.

import { prisma } from '../server/db'
import {
  buildPlaceBackfillPlan,
  type PlaceBackfillEventInput,
} from '../src/lib/gedcom/placeBackfillPlan'

async function main(): Promise<void> {
  // --dry-run is accepted for clarity even though it is the default; only
  // --apply writes.
  const dryRun = !process.argv.includes('--apply')

  const members = await prisma.familyMember.findMany({
    select: { id: true, treeId: true, name: true, birthPlace: true },
    orderBy: { createdAt: 'asc' },
  })
  const memberById = new Map(members.map((member) => [member.id, member]))

  const events = await prisma.lifeEvent.findMany({
    select: { id: true, treeId: true, memberId: true, eventType: true, placeId: true },
    orderBy: { createdAt: 'asc' },
  })

  const existingPlaces = await prisma.place.findMany({
    select: { id: true, treeId: true, displayName: true, normalizedName: true },
    orderBy: { createdAt: 'asc' },
  })

  const inputs: PlaceBackfillEventInput[] = events.map((event) => ({
    eventId: event.id,
    treeId: event.treeId,
    memberId: event.memberId,
    eventType: event.eventType,
    existingPlaceId: event.placeId,
    placeText:
      event.eventType === 'BIRTH' ? memberById.get(event.memberId)?.birthPlace ?? null : null,
  }))
  const plan = buildPlaceBackfillPlan(
    inputs,
    existingPlaces.map((place) => ({
      treeId: place.treeId,
      normalizedName: place.normalizedName,
      displayName: place.displayName,
    })),
  )

  const skipLinked = plan.skips.filter((s) => s.reason === 'already-linked').length
  const skipEmpty = plan.skips.length - skipLinked

  console.log(`FamilyMembers read          : ${members.length}`)
  console.log(`LifeEvents read             : ${events.length}`)
  console.log(`Planned Place creation      : ${plan.createPlaces.length}`)
  console.log(`Planned LifeEvent linking   : ${plan.linkEvents.length}`)
  console.log(`Skip already linked (idempotent)  : ${skipLinked}`)
  console.log(`Skip empty place text       : ${skipEmpty}`)
  console.log('New place examples (max 5):')
  for (const place of plan.createPlaces.slice(0, 5)) {
    console.log(`  tree ${place.treeId} | "${place.displayName}" | key "${place.normalizedName}"`)
  }

  if (dryRun) {
    console.log('Dry-run: nothing written to the database. Use --apply to write.')
    return
  }

  const placeIdByKey = new Map<string, string>()
  for (const place of existingPlaces) {
    placeIdByKey.set(`${place.treeId}::${place.normalizedName}`, place.id)
  }

  let upserted = 0
  for (const place of plan.createPlaces) {
    const key = `${place.treeId}::${place.normalizedName}`
    // Add-only: empty update, the existing place displayName is never overwritten.
    const row = await prisma.place.upsert({
      where: {
        treeId_normalizedName: { treeId: place.treeId, normalizedName: place.normalizedName },
      },
      create: {
        treeId: place.treeId,
        displayName: place.displayName,
        normalizedName: place.normalizedName,
      },
      update: {},
    })
    placeIdByKey.set(key, row.id)
    upserted += 1
  }

  let linked = 0
  for (const link of plan.linkEvents) {
    const placeId = placeIdByKey.get(`${link.treeId}::${link.normalizedName}`)
    if (placeId === undefined) {
      console.warn(
        `Skipping event ${link.eventId}: placeId not found for key "${link.normalizedName}"`,
      )
      continue
    }
    await prisma.lifeEvent.update({
      where: { id: link.eventId },
      data: { placeId },
    })
    linked += 1
  }

  console.log(
    `Done: ${upserted} Place upserted, ${linked} LifeEvent linked. No existing data was modified.`,
  )
}

main().catch((error: unknown) => {
  console.error('Backfill failed:', error)
  process.exit(1)
})
