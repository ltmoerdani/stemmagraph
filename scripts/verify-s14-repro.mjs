#!/usr/bin/env node
// S-14 U5 repro harness (AC e): proof for a 6+ generation tree where the card
// did not appear. Scenario from the report on 21 Aug: fill the form, save, and
// the card does not show up on the canvas.
// Test path: S-09 pure functions (applyGenerationLimit, expandBranch,
// countGenerationSpan, collapseToDefaultLimit) bundled on the fly with esbuild,
// following the verify-canvas-scale.mjs pattern. Repros under test:
//   A) 7-generation chain tree, add a child below the deepest visible
//      generation (g5 -> g6): without the hidden reveal (original bug), the
//      card stays hidden; with expandBranch(parent) per the U3 effect it shows.
//   A2) add a child below the absolute deepest generation (g7 -> g8): same.
//   B) plain member without relations (root generation): visible immediately.
//   C) refresh: the member list is rehydrated into new objects while the
//      generation limit state is kept by the component, so all new members
//      still show.
// MANUAL SMOKE (completed in the gate session): npm run dev, build a 6+
// generation tree through the UI (or import the GEDCOM fixture), repeat
// A/A2/B, reload.
// Exit code 0 = all assertions passed.

import { mkdirSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = join(SCRIPT_DIR, '..')
const WORK_DIR = join(SCRIPT_DIR, '.verify-s14-work')

let passedCount = 0
let failedCount = 0
const check = (label, ok, detail = '') => {
  if (ok) { passedCount++; console.log(`  PASS ${label}${detail ? ` (${detail})` : ''}`) }
  else { failedCount++; console.log(`  FAIL ${label}${detail ? ` (${detail})` : ''}`) }
}
const section = (t) => console.log(`\n== ${t}`)

// Chain tree of 7 generations: m1 (g1) has no parent, m2 (g2) parent is m1, and
// so on up to m7 (g7).
const chain = () => {
  const out = []
  for (let g = 1; g <= 7; g++) {
    out.push({
      id: `m${g}`,
      name: `Chain member g${g}`,
      nickname: undefined,
      birthDate: '1990-01-01',
      gender: g % 2 === 0 ? 'female' : 'male',
      isAlive: true,
      generation: g,
      maritalStatus: 'married',
      parentIds: g === 1 ? [] : [`m${g - 1}`],
    })
  }
  return out
}

const main = async () => {
  section('Bundle pure functions (esbuild)')
  mkdirSync(WORK_DIR, { recursive: true })
  const outfile = join(WORK_DIR, 'generations.mjs')
  await build({
    entryPoints: [join(ROOT, 'src/components/FamilyTree/generations/index.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile,
  })
  const { applyGenerationLimit, expandBranch, countGenerationSpan,
    collapseToDefaultLimit, DEFAULT_GENERATION_LIMIT_STATE } = await import(outfile)

  section('Dataset: 7-generation chain tree')
  const members = chain()
  check('tree span = 7 generations', countGenerationSpan(members) === 7)

  const ids = (arr) => arr.map((m) => m.id).sort()
  const defaultState = { ...DEFAULT_GENERATION_LIMIT_STATE }

  section('A. add a child below the deepest visible generation (g5 -> g6)')
  const base = applyGenerationLimit(members, defaultState)
  check('default 5-gen window: m6 and m7 hidden', base.visibleMembers.length === 5 && !ids(base.visibleMembers).includes('m6'))
  const childG6 = { id: 'new-g6', name: 'New child g6', nickname: undefined, birthDate: '2026-01-01', gender: 'male', isAlive: true, generation: 6, maritalStatus: 'single', parentIds: ['m5'] }
  const withChild = [...members, childG6]
  check('bug repro: without reveal, the g6 child does NOT appear', !ids(applyGenerationLimit(withChild, defaultState).visibleMembers).includes('new-g6'))
  const revealed = applyGenerationLimit(withChild, expandBranch(defaultState, 'm5'))
  check('reveal expandBranch(parent m5): the g6 child APPEARS', ids(revealed.visibleMembers).includes('new-g6'))

  section('A2. add a child below the absolute deepest generation (g7 -> g8)')
  const childG8 = { id: 'new-g8', name: 'New child g8', nickname: undefined, birthDate: '2026-01-01', gender: 'female', isAlive: true, generation: 8, maritalStatus: 'single', parentIds: ['m7'] }
  const withBoth = [...withChild, childG8]
  const stateA = expandBranch(defaultState, 'm5')
  check('repro: the g8 child is hidden before reveal', !ids(applyGenerationLimit(withBoth, defaultState).visibleMembers).includes('new-g8'))
  const stateA2 = expandBranch(stateA, 'm7')
  check('reveal expandBranch(m7): the g8 child APPEARS', ids(applyGenerationLimit(withBoth, stateA2).visibleMembers).includes('new-g8'))

  section('B. plain member without relations (root generation)')
  const plain = { id: 'new-plain', name: 'Plain member', nickname: undefined, birthDate: '2026-01-01', gender: 'male', isAlive: true, generation: 1, maritalStatus: 'single', parentIds: [] }
  const withPlain = [...withBoth, plain]
  check('plain member shows immediately without expansion', ids(applyGenerationLimit(withPlain, stateA2).visibleMembers).includes('new-plain'))

  section('C. refresh: rehydrate new objects, limit state preserved')
  const rehydrated = withPlain.map((m) => ({ ...m, parentIds: [...(m.parentIds ?? [])] }))
  const vis = ids(applyGenerationLimit(rehydrated, stateA2).visibleMembers)
  check('after refresh: the g6 child still shows', vis.includes('new-g6'))
  check('after refresh: the g8 child still shows', vis.includes('new-g8'))
  check('after refresh: the plain member still shows', vis.includes('new-plain'))

  section('S-09 regression: collapse restores the default limit')
  const collapsed = applyGenerationLimit(rehydrated, collapseToDefaultLimit(stateA2))
  const col = ids(collapsed.visibleMembers)
  check('collapse: 6 visible (5 chain + plain), new-g6 and new-g8 hidden again', collapsed.visibleMembers.length === 6 && !col.includes('new-g6') && !col.includes('new-g8'))

  rmSync(WORK_DIR, { recursive: true, force: true })
  console.log(`\nS14-REPRO: ${passedCount} passed, ${failedCount} failed`)
  process.exit(failedCount === 0 ? 0 : 1)
}

main().catch((err) => { console.error(err); process.exit(1) })
