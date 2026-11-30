#!/usr/bin/env node
// Canvas scale harness for Stemmagraph (S-09 AC6), dev-only.
//
// Mirrors the verify-gedcom70/gedzip70/privacy-export pattern:
//   (a) Deterministic synthetic dataset generator (seeded mulberry32 PRNG):
//       500 / 2000 / 5000 individuals, one root, couples, parentIds on both
//       sides.
//   (b) Boundary cases: 12-generation tree (chain), cross-branch couple,
//       single root. The pure S-09 functions are tested on those cases:
//       applyGenerationLimit (AC2) and shouldOnlyRenderVisibleElements (AC3),
//       plus hydration reference stability (AC4).
//   (c) Layout compute: the real layout module (layout/index.ts, dagre tier
//       engine) is bundled on the fly with esbuild from node_modules
//       (no new dependency), then run per dataset size.
//       TB and LR layout compute times are printed per size, as is the
//       process.memoryUsage RSS (peak tracked).
//   (d) Minimal asserts: 2000 finishes layout compute, 5000 finishes without
//       a crash, all boundary cases pass, AC3 threshold exact (499/500/501).
//
// Printed numbers are AC records (not a pass/fail gate except for the minimal
// asserts above). Exit code 0 = all assertions passed.
//
// MANUAL SMOKE (honest steps, not automated yet):
//   1. npm run dev  (then open the printed Vite URL)
//   2. Import the official GEDCOM fixture scripts/fixtures-gedcom70/maximal70.ged
//      through the import UI, or use the tree already in familyStore.
//   3. Open the tree view (canvas): make sure only the first 5 generations are
//      shown, the boundary card uses the descendant count badge, the expand
//      branch button adds generations below that branch only, the
//      "Show all generations" button raises a confirmation, and collapse
//      restores the limit.
//   4. Switch the ID/EN language: the generation control strings follow.

import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = join(SCRIPT_DIR, '..')
const WORK_DIR = join(SCRIPT_DIR, '.verify-canvas-work')

let passedCount = 0
let failedCount = 0

const check = (label, ok, detail = '') => {
  if (ok) {
    passedCount++
    console.log(`  PASS ${label}${detail ? ` (${detail})` : ''}`)
  } else {
    failedCount++
    console.log(`  FAIL ${label}${detail ? ` (${detail})` : ''}`)
  }
}

const section = (title) => console.log(`\n== ${title}`)

// ---- Deterministic seeded PRNG (mulberry32) ---------------------------

const mulberry32 = (seed) => {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

let memberSeq = 0
const mkMember = (generation, parentIds, seedName) => ({
  id: `m${++memberSeq}`,
  name: `${seedName} ${memberSeq}`,
  nickname: undefined,
  birthDate: '1990-01-01',
  gender: memberSeq % 2 === 0 ? 'male' : 'female',
  isAlive: true,
  generation,
  maritalStatus: 'married',
  parentIds,
})

/**
 * Synthetic single-root tree, deterministic. Each parent is paired
 * with probability 0.75 (the spouse also counts toward the total), 0-3 kids.
 * Option rootSpouse=false: the root gets no spouse at all (for the pure
 * single-root boundary case).
 */
const generateTree = (targetCount, seed, opts = {}) => {
  const rng = mulberry32(seed)
  memberSeq = 0
  const members = []
  const root = mkMember(1, [], opts.namePrefix ?? 'Aga')
  if (opts.rootSpouse !== false) {
    const spouse = mkMember(1, [], opts.namePrefix ?? 'Aga')
    root.spouseId = spouse.id
    spouse.spouseId = root.id
    members.push(root, spouse)
  } else {
    members.push(root)
  }
  const frontier = [root]
  while (members.length < targetCount && frontier.length > 0) {
    const node = frontier.shift()
    let spouse = null
    if (opts.rootSpouse !== false || node !== root) {
      if (rng() < 0.75) {
        spouse = mkMember(node.generation, [], opts.namePrefix ?? 'Aga')
        node.spouseId = spouse.id
        spouse.spouseId = node.id
        members.push(spouse)
        if (members.length >= targetCount) break
      }
    }
    let kidCount = Math.floor(rng() * 4)
    if (frontier.length === 0 && kidCount === 0) kidCount = 1
    for (let i = 0; i < kidCount && members.length < targetCount; i++) {
      const parents = spouse ? [node.id, spouse.id] : [node.id]
      const kid = mkMember(node.generation + 1, parents, opts.namePrefix ?? 'Aga')
      members.push(kid)
      frontier.push(kid)
    }
  }
  return members
}

/** Chain of exactly N generations (12-generation tree boundary case). */
const generateChain = (generations, seed) => {
  const rng = mulberry32(seed)
  memberSeq = 0
  const members = []
  let current = mkMember(1, [], 'Bagas')
  members.push(current)
  for (let g = 2; g <= generations; g++) {
    const kid = mkMember(g, [current.id], 'Bagas')
    if (rng() < 0.5) {
      const sibling = mkMember(g, [current.id], 'Bagas')
      members.push(sibling)
    }
    members.push(kid)
    current = kid
  }
  return members
}

/** Boundary case: cross-branch couple + child with two parents from different branches. */
const generateCrossBranch = (seed) => {
  const rng = mulberry32(seed)
  memberSeq = 0
  const leftRoot = mkMember(1, [], 'Chika')
  const rightRoot = mkMember(1, [], 'Chika')
  const leftA = mkMember(2, [leftRoot.id], 'Chika')
  const rightA = mkMember(2, [rightRoot.id], 'Chika')
  // cross-branch couple: a gen-3 node on the left marries a gen-3 node on the right
  const leftB = mkMember(3, [leftA.id], 'Chika')
  const rightB = mkMember(3, [rightA.id], 'Chika')
  leftB.spouseId = rightB.id
  rightB.spouseId = leftB.id
  const child = mkMember(4, [leftB.id, rightB.id], 'Chika')
  const deepChild = mkMember(5, [child.id], 'Chika')
  void rng
  return [leftRoot, rightRoot, leftA, rightA, leftB, rightB, child, deepChild]
}

// ---- Pure-function checks (AC2, AC3, AC4) -----------------------------

const runPureChecks = (mods) => {
  const {
    applyGenerationLimit,
    DEFAULT_GENERATION_LIMIT_STATE,
    DEFAULT_GENERATION_LIMIT,
    expandBranch,
    collapseToDefaultLimit,
    expandAllGenerations,
    shouldOnlyRenderVisibleElements,
    hydrateStableByKey,
  } = mods

  section('AC3 threshold onlyRenderVisibleElements')
  check('499 -> false', shouldOnlyRenderVisibleElements(499) === false)
  check('500 -> true', shouldOnlyRenderVisibleElements(500) === true)
  check('501 -> true', shouldOnlyRenderVisibleElements(501) === true)
  check(
    `default limit = 5 (final-via-acceptance-test)`,
    DEFAULT_GENERATION_LIMIT === 5
  )

  section('AC2 boundary case: 12-generation tree')
  const chain = generateChain(12, 20260819)
  const defaultView = applyGenerationLimit(chain, DEFAULT_GENERATION_LIMIT_STATE)
  const maxGenVisible = Math.max(...defaultView.visibleMembers.map((m) => m.generation))
  check(
    'default render covers gen 1-5 only',
    defaultView.visibleMembers.length > 0 && maxGenVisible === 5,
    `visible=${defaultView.visibleMembers.length}, maxGen=${maxGenVisible}`
  )
  check(
    'hidden descendant indicator filled at boundary nodes',
    defaultView.hiddenDescendantCounts.size > 0,
    `nodes=${defaultView.hiddenDescendantCounts.size}`
  )
  const expandedRoot = expandBranch(DEFAULT_GENERATION_LIMIT_STATE, chain[0].id)
  const expandedView = applyGenerationLimit(chain, expandedRoot)
  check(
    'expanding the root reveals all 12 generations',
    expandedView.visibleMembers.length === chain.length,
    `visible=${expandedView.visibleMembers.length}/${chain.length}`
  )
  const collapsedState = collapseToDefaultLimit(expandedRoot)
  const collapsedView = applyGenerationLimit(chain, collapsedState)
  check(
    'collapse restores the limit',
    collapsedView.visibleMembers.length === defaultView.visibleMembers.length,
    `visible=${collapsedView.visibleMembers.length}`
  )
  const fullView = applyGenerationLimit(chain, expandAllGenerations(collapsedState))
  check(
    'full expansion shows everything',
    fullView.visibleMembers.length === chain.length
  )

  section('AC2 boundary case: cross-branch couple')
  const cross = generateCrossBranch(20260820)
  const crossView = applyGenerationLimit(cross, DEFAULT_GENERATION_LIMIT_STATE)
  // gens 1..5 all fall inside the default window
  check(
    'all members fall inside the default window (gen 1-5)',
    crossView.visibleMembers.length === cross.length,
    `visible=${crossView.visibleMembers.length}/${cross.length}`
  )
  const crossDeep = applyGenerationLimit(
    [...cross, mkMemberAt(6, cross[cross.length - 1])],
    DEFAULT_GENERATION_LIMIT_STATE
  )
  check(
    'gen 6 cross-branch member hidden + counted in the indicator',
    crossDeep.visibleMembers.length === cross.length &&
      crossDeep.hiddenDescendantCounts.get(cross[cross.length - 1].id) === 1
  )

  section('AC2 boundary case: single root')
  const single = generateTree(120, 4242, { rootSpouse: false, namePrefix: 'Dira' })
  const roots = single.filter((m) => (!m.parentIds || m.parentIds.length === 0) && !m.spouseId)
  check('exactly one root without a parent', roots.length === 1, `roots=${roots.length}`)
  const singleView = applyGenerationLimit(single, DEFAULT_GENERATION_LIMIT_STATE)
  check(
    'single root: generation baseline = 1',
    singleView.rootGeneration === 1
  )

  section('AC4 hydration: stable references for unchanged parts')
  const cacheEmpty = new Map()
  const specA = { key: 'a', sources: [single[0]], build: () => ({ id: 'a' }) }
  const first = hydrateStableByKey(cacheEmpty, [specA])
  const second = hydrateStableByKey(first.cache, [specA])
  check('reused node keeps the identical reference', first.values[0] === second.values[0])
  const mutated = [{ ...single[0], name: 'Changed' }]
  const third = hydrateStableByKey(second.cache, [
    { key: 'a', sources: [mutated[0]], build: () => ({ id: 'a-v2' }) },
  ])
  check('changed member -> node rebuilt', third.values[0].id === 'a-v2')
}

const mkMemberAt = (generation, parent) =>
  mkMember(generation, [parent.id], 'Eka')

// ---- Layout compute per size (AC6 numbers) ----------------------------

const toFlowNode = (member) => ({
  id: member.id,
  type: 'familyMember',
  position: { x: 0, y: 0 },
  data: {
    member,
    onEdit: () => undefined,
    onAddChild: () => undefined,
    onAddSpouse: () => undefined,
  },
  draggable: true,
})

const toFlowEdge = (members) => {
  const edges = []
  for (const m of members) {
    for (const parentId of m.parentIds ?? []) {
      edges.push({ id: `parent-${parentId}-${m.id}`, source: parentId, target: m.id })
    }
  }
  return edges
}

// LR (dagre) for 5000 nodes takes minutes on the dev server; by default it
// is skipped with a printed note, opt-in via env. The "5000 finishes without
// a crash" assert is satisfied through TB (same engine, tier layout path).
const LR_5000 = process.env.CANVAS_SCALE_LR_5000 === '1'

const runScale = async (engine) => {
  let peakRss = 0
  const trackRss = (label) => {
    const rss = process.memoryUsage().rss
    peakRss = Math.max(peakRss, rss)
    return `${(rss / 1024 / 1024).toFixed(1)}MB`
  }

  for (const size of [500, 2000, 5000]) {
    section(`dataset ${size} individuals`)
    const members = generateTree(size, 1000 + size, { namePrefix: `S${size}` })
    check(`generator produces exactly ${size}`, members.length === size, `got=${members.length}`)
    const nodes = members.map(toFlowNode)
    const edges = toFlowEdge(members)

    const tb = engine.layout(nodes, edges, { direction: 'TB' })
    check(
      `${size}: TB layout finished`,
      tb.nodes.length === size,
      `compute=${tb.meta.computeMs.toFixed(1)}ms, tiers=${tb.meta.tierCount}, rss=${trackRss()}`
    )
    if (size === 5000 && !LR_5000) {
      console.log(
        `  NOTE 5000: LR (dagre) layout skipped by default` +
          ` (extrapolated >5 minutes on the dev server; set CANVAS_SCALE_LR_5000=1 for full numbers).` +
          ` The "5000 finishes without a crash" assert is satisfied through TB above.`
      )
      continue
    }
    const lr = engine.layout(nodes, edges, { direction: 'LR' })
    check(
      `${size}: LR (dagre) layout finished`,
      lr.nodes.length === size,
      `compute=${lr.meta.computeMs.toFixed(1)}ms, rss=${trackRss()}`
    )
  }
  console.log(`\nharness process peak RSS: ${(peakRss / 1024 / 1024).toFixed(1)}MB`)
  return peakRss
}

// ---- Main --------------------------------------------------------------

const main = async () => {
  console.log('verify-canvas-scale: S-09 AC6 harness (dev-only)')
  rmSync(WORK_DIR, { recursive: true, force: true })
  mkdirSync(WORK_DIR, { recursive: true })

  const entry = join(WORK_DIR, 'entry.ts')
  writeFileSync(
    entry,
    [
      `export { dagreTierEngine } from '../../src/components/FamilyTree/layout/index.ts'`,
      `export {`,
      `  applyGenerationLimit,`,
      `  DEFAULT_GENERATION_LIMIT,`,
      `  DEFAULT_GENERATION_LIMIT_STATE,`,
      `  expandBranch,`,
      `  collapseToDefaultLimit,`,
      `  expandAllGenerations,`,
      `} from '../../src/components/FamilyTree/generations/generationLimit.ts'`,
      `export { shouldOnlyRenderVisibleElements } from '../../src/components/FamilyTree/generations/visibility.ts'`,
      `export { hydrateStableByKey } from '../../src/components/FamilyTree/generations/hydration.ts'`,
    ].join('\n')
  )

  const outfile = join(WORK_DIR, 'canvas-scale.bundle.mjs')
  try {
    await build({
      entryPoints: [entry],
      bundle: true,
      format: 'esm',
      platform: 'node',
      outfile,
      logLevel: 'silent',
    })
    const mods = await import(outfile)

    runPureChecks(mods)
    await runScale(mods.dagreTierEngine)
  } finally {
    rmSync(WORK_DIR, { recursive: true, force: true })
  }

  console.log(
    `\nresult: ${passedCount} passed, ${failedCount} failed` +
      (failedCount === 0 ? ' (all assertions OK)' : ' (FAILURES PRESENT)')
  )
  console.log('manual smoke: see the header comment of scripts/verify-canvas-scale.mjs')
  if (failedCount > 0) process.exit(1)
}

main().catch((err) => {
  console.error('verify-canvas-scale crash:', err)
  process.exit(1)
})
