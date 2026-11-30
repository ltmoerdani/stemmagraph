#!/usr/bin/env node
// S-14 round-2 harness (QA put-1 request): end-to-end proof of the store +
// mock adapter roundtrip for the addMemberWithRelationship path after the fix
// for the 4 put-1 findings. Pattern: bundle the real store with esbuild (mock
// adapter by default), then assert on rehydrated state, not on the input
// payload.
//
//   A. add-child (biological_child) to a target => parentChild edge CREATED
//      (simulating the createFamilyEdgeSpecs reader), child.parentIds contains
//      the target, and the child is found in members.
//   B. add-spouse (partner) to a target that is NOT paired yet => marriage edge
//      created consistently in both directions (spouseIds contain each other),
//      exactly one edge per couple via the sorted couple key.
//   C. add-spouse (partner) to a target that IS already paired. RECORDED
//      POLICY: the adapter layer does not enforce monogamy; the second
//      relation is stored as is and hydration collects ALL spouses into
//      spouseIds, so the canvas draws two marriage edges (one per couple,
//      deduped by couple key). What is asserted: no crash, the member is
//      still created, the new spouse enters the target spouseIds, and there is
//      exactly one edge for the new couple.
//   D. the id returned by addMemberWithRelationship exists in members
//      (Finding-1 chain: the reveal modal uses this id, it must match the id
//      in the store).
//
// Exit code 0 = all assertions passed.

import { mkdirSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = join(SCRIPT_DIR, '..')
const WORK_DIR = join(SCRIPT_DIR, '.verify-s14-roundtrip-work')

let passedCount = 0
let failedCount = 0
const check = (label, ok, detail = '') => {
  if (ok) { passedCount++; console.log(`  PASS ${label}${detail ? ` (${detail})` : ''}`) }
  else { failedCount++; console.log(`  FAIL ${label}${detail ? ` (${detail})` : ''}`) }
}
const section = (t) => console.log(`\n== ${t}`)

// Data-level mirror of the createFamilyEdgeSpecs edge reader
// (ReactFlowFamilyTree): parentChild is built from child.parentIds, marriage is
// deduped per sorted couple key (smallId + '|' + largeId).
const simParentChildEdges = (members) => {
  const edges = []
  const byId = new Map(members.map((m) => [m.id, m]))
  members.forEach((m) => {
    ;(m.parentIds ?? []).forEach((p) => {
      if (byId.has(p)) edges.push(`parent-${p}-${m.id}`)
    })
  })
  return edges
}
const simMarriageEdges = (members) => {
  const byId = new Map(members.map((m) => [m.id, m]))
  const seen = new Set()
  members.forEach((m) => {
    const list = m.spouseIds ?? (m.spouseId ? [m.spouseId] : [])
    list.forEach((raw) => {
      const s = byId.get(raw)
      if (!s) return
      const key = m.id < s.id ? `${m.id}|${s.id}` : `${s.id}|${m.id}`
      if (seen.has(key)) return
      seen.add(key)
    })
  })
  return Array.from(seen)
}

const payload = (name, birthDate, gender) => ({
  id: `ignored-local-${name.toLowerCase().replace(/\s+/g, '-')}`,
  name,
  nickname: undefined,
  birthDate,
  gender,
  isAlive: true,
  generation: 99, // deliberately wrong; the store must recompute from the target
  maritalStatus: 'married',
})

const main = async () => {
  section('Bundle the real store + mock adapter (esbuild)')
  mkdirSync(WORK_DIR, { recursive: true })
  const outfile = join(WORK_DIR, 'familyStore.bundle.mjs')
  await build({
    entryPoints: [join(ROOT, 'src/store/familyStore.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile,
    tsconfig: join(ROOT, 'tsconfig.app.json'),
    define: { 'import.meta.env': '{"VITE_DATA_ADAPTER":"mock"}' },
  })
  const { useFamilyStore } = await import(outfile)

  const st = useFamilyStore.getState()
  st.setCurrentFamilyTreeId('wijaya-family')
  await st.fetchMembers('wijaya-family')
  const seed = useFamilyStore.getState()
  console.log('seed members:', seed.members.length, '| seed relationships:', seed.relationships.length)
  check('seed loaded', seed.members.length >= 11 && seed.relationships.length >= 18)

  // Target states: 3 has no spouse yet, 1 is already paired with 2.
  const t3 = seed.members.find((m) => m.id === '3')
  const t1 = seed.members.find((m) => m.id === '1')
  check('precondition target 3 has no spouse yet', !t3?.spouseId && (t3?.spouseIds?.length ?? 0) === 0)
  check('precondition target 1 is paired with 2', t1?.spouseId === '2' && (t1?.spouseIds ?? []).includes('2'))

  section('A. add-child (biological_child) to target 1')
  const childId = await useFamilyStore
    .getState()
    .addMemberWithRelationship(payload('Roundtrip Child', '2020-06-01', 'male'), 'biological_child', '1')
  const sA = useFamilyStore.getState()
  const child = sA.members.find((m) => m.id === childId)
  check('D. id returned by addMemberWithRelationship exists in members', !!child, `id=${childId}`)
  check('A. child found in members', !!child)
  check('A. child.parentIds contains the target', (child?.parentIds ?? []).includes('1'))
  check('A. parentChild edge created (createFamilyEdgeSpecs reader)',
    simParentChildEdges(sA.members).includes(`parent-1-${childId}`))
  const relDir = sA.relationships.find(
    (r) => r.type === 'parent' && r.memberId === '1' && r.relatedId === childId,
  )
  check('A. relation stored in the parent direction (memberId=parent, relatedId=child)', !!relDir)
  check('A. generation recomputed by the store from the target', child?.generation === (t1?.generation ?? 1) + 1,
    `gen=${child?.generation}`)

  section('B. add-spouse (partner) to target 3 (not paired yet)')
  const spouseId = await useFamilyStore
    .getState()
    .addMemberWithRelationship(payload('Roundtrip Spouse', '1990-02-02', 'female'), 'partner', '3')
  const sB = useFamilyStore.getState()
  const newSpouse = sB.members.find((m) => m.id === spouseId)
  const target3 = sB.members.find((m) => m.id === '3')
  check('D. id returned by the spouse path exists in members', !!newSpouse, `id=${spouseId}`)
  check('B. new spouse spouseIds contains the target', (newSpouse?.spouseIds ?? []).includes('3'))
  check('B. target spouseIds contains the new spouse', (target3?.spouseIds ?? []).includes(spouseId))
  check('B. target legacy spouseId = first spouse', target3?.spouseId === spouseId)
  const pairKey = `3|${spouseId}`.split('|').sort().join('|')
  check('B. exactly one marriage edge for the couple',
    simMarriageEdges(sB.members).filter((k) => k === pairKey).length === 1)
  check('B. seed couple 1|2 marriage edge is not duplicated',
    simMarriageEdges(sB.members).filter((k) => k === '1|2').length === 1)

  section('C. add-spouse (partner) to target 1 (ALREADY paired with 2)')
  console.log('  Policy: the adapter does not enforce monogamy; the second relation is stored,')
  console.log('  hydration collects all spouses into spouseIds, and the canvas draws')
  console.log('  one edge per couple (deduped by sorted couple key).')
  let crashed = false
  let secondSpouseId = ''
  try {
    secondSpouseId = await useFamilyStore
      .getState()
      .addMemberWithRelationship(payload('Roundtrip Second Spouse', '1988-03-03', 'female'), 'partner', '1')
  } catch (err) {
    crashed = true
    console.log('  unexpected error:', err instanceof Error ? err.message : String(err))
  }
  const sC = useFamilyStore.getState()
  const target1 = sC.members.find((m) => m.id === '1')
  const second = sC.members.find((m) => m.id === secondSpouseId)
  check('C. no crash', !crashed)
  check('C. second member still created', !!second, `id=${secondSpouseId}`)
  check('C. target spouseIds contains 2 and the new spouse',
    (target1?.spouseIds ?? []).includes('2') && (target1?.spouseIds ?? []).includes(secondSpouseId),
    `spouseIds=${JSON.stringify(target1?.spouseIds)}`)
  check('C. legacy spouseId stays the first spouse (2)', target1?.spouseId === '2')
  const newPairKey = [ '1', secondSpouseId ].sort().join('|')
  check('C. exactly one marriage edge for the new couple',
    simMarriageEdges(sC.members).filter((k) => k === newPairKey).length === 1)
  check('C. old couple 1|2 marriage edge stays exactly one',
    simMarriageEdges(sC.members).filter((k) => k === '1|2').length === 1)

  rmSync(WORK_DIR, { recursive: true, force: true })
  console.log(`\n${passedCount} passed, ${failedCount} failed`)
  process.exit(failedCount === 0 ? 0 : 1)
}

main().catch((err) => { console.error(err); process.exit(1) })
