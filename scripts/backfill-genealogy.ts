// Idempotent add-only genealogy backfill script (ADR 0011 phase 2, S1F2-B).
//
// Source: FamilyMember.birthDate / deathDate (legacy text).
// Goal  : PartialDate (originalDateString VERBATIM, never overwritten)
//         + LifeEvent eventType BIRTH/DEATH linked to the member.
//
// Usage:
//   DATABASE_URL="file:./prisma/dev.db" npx tsx scripts/backfill-genealogy.ts --dry-run
//   DATABASE_URL="file:./prisma/dev.db" npx tsx scripts/backfill-genealogy.ts
//
// Idempotent: before writing, the script reads existing BIRTH/DEATH
// LifeEvents; members that already have a related event are skipped
// (reason already-exists), so re-running it any number of times yields the
// same result (add-only, no update or delete). Pure planning lives in
// src/lib/gedcom/backfillPlan.ts (buildBackfillPlan, toPartialDateColumns);
// this file only does database I/O and reporting.

import { prisma } from '../server/db'
import {
  buildBackfillPlan,
  toPartialDateColumns,
  type BackfillMemberInput,
} from '../src/lib/gedcom/backfillPlan'
import type { ParsedEventDate } from '../src/lib/gedcom/parseEventDate'

/** Condensed parse result for the dry-run report examples. */
function describeParse(date: ParsedEventDate): string {
  if (date.dateKind === 'RANGE') {
    return `RANGE ${date.from.year ?? '?'} to ${date.to.year ?? '?'}`
  }
  const y = 'year' in date && date.year !== undefined ? date.year : '?'
  const m = 'month' in date && date.month !== undefined ? `-${String(date.month).padStart(2, '0')}` : ''
  const d = 'day' in date && date.day !== undefined ? `-${String(date.day).padStart(2, '0')}` : ''
  return `${date.dateKind} ${y}${m}${d}`
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run')

  const members = await prisma.familyMember.findMany({
    select: { id: true, treeId: true, name: true, birthDate: true, deathDate: true },
    orderBy: { createdAt: 'asc' },
  })

  const existingEvents = await prisma.lifeEvent.findMany({
    where: { eventType: { in: ['BIRTH', 'DEATH'] } },
    select: { memberId: true, eventType: true },
  })
  const existingByMember = new Map<string, string[]>()
  for (const event of existingEvents) {
    const list = existingByMember.get(event.memberId) ?? []
    list.push(event.eventType)
    existingByMember.set(event.memberId, list)
  }

  const inputs: BackfillMemberInput[] = members.map((member) => ({
    id: member.id,
    treeId: member.treeId,
    name: member.name,
    birthDate: member.birthDate,
    deathDate: member.deathDate,
    existingEventTypes: existingByMember.get(member.id) ?? [],
  }))
  const plan = buildBackfillPlan(inputs)

  const birthActions = plan.actions.filter((a) => a.eventType === 'BIRTH').length
  const deathActions = plan.actions.length - birthActions
  const skipExists = plan.skips.filter((s) => s.reason === 'already-exists').length
  const skipEmpty = plan.skips.length - skipExists

  console.log(`Members read              : ${members.length}`)
  console.log(`Planned LifeEvent creation : ${plan.actions.length} (BIRTH ${birthActions}, DEATH ${deathActions})`)
  console.log(`Skip already present (idempotent): ${skipExists}`)
  console.log(`Skip empty source         : ${skipEmpty}`)
  console.log('Parse result examples (max 5):')
  for (const action of plan.actions.slice(0, 5)) {
    console.log(`  ${action.memberName} | ${action.eventType} | "${action.date.originalDateString}" -> ${describeParse(action.date)}`)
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
        eventType: action.eventType,
        date: { create: toPartialDateColumns(action.date) },
      },
    })
    created += 1
  }
  console.log(`Done: ${created} PartialDate + ${created} LifeEvent created. No existing data was modified.`)
}

main().catch((error: unknown) => {
  console.error('Backfill failed:', error)
  process.exit(1)
})
