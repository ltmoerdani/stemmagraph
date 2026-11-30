#!/usr/bin/env node
// Poster PDF structure harness for Stemmagraph (S-10 U6), dev-only.
//
// Mirrors the verify-canvas-scale/verify-gedcom70 pattern:
//   (a) Deterministic synthetic dataset (seeded mulberry32 PRNG):
//       one root couple, varying branches, target > 30 individuals
//       spread across at least 3 generations.
//   (b) Mandatory unicode names: one Javanese script name (block
//       U+A980..U+A9DF) and one Latin extended diacritics name
//       (Latin Extended-A), plus one Balinese script name as a bonus for
//       the U3 font coverage.
//   (c) The real renderer (src/lib/poster/) is bundled on the fly with
//       esbuild from node_modules (no new dependency). Noto OFL fonts
//       are read from public/fonts and injected through the renderer options
//       (Node harness path, not a browser fetch).
//   (d) Structure verification by loading the result back with pdf-lib per
//       paper choice (A4 and A1): exactly 1 page, page size matching the
//       selected paper in mm (0.5 pt tolerance), at least 1 embedded font,
//       and byte size < 5 MB.
//
// Exit code 0 = all assertions passed.

import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRef } from 'pdf-lib'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = join(SCRIPT_DIR, '..')
const WORK_DIR = join(SCRIPT_DIR, '.verify-poster-work')
const FONTS_DIR = join(ROOT, 'public', 'fonts')

/** Poster file size limit per AC U6. */
const MAX_BYTES = 5 * 1024 * 1024
/** mm to pt conversion tolerance when comparing page size. */
const SIZE_TOL_PT = 0.5
const PT_PER_MM = 72 / 25.4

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

// ---- Synthetic dataset -------------------------------------------------

/** Javanese script name (Sekar) for U+A980..U+A9DF glyph coverage. */
const JAVANESE_NAME = 'ꦱꦼꦏꦂ'
/** Latin extended diacritics name (a-acute, r-caron: Latin Extended-A). */
const LATIN_EXTENDED_NAME = 'Lukáš Dvořák'
/** Balinese script name (Suyini) as a bonus for U+1B00..U+1B7F block coverage. */
const BALINESE_NAME = 'ᬲᬸᬬᬶ'

const isJavaneseText = (text) =>
  /[\u{A980}-\u{A9DF}]/u.test(text)
const isBalineseText = (text) =>
  /[\u{1B00}-\u{1B7F}]/u.test(text)
const isLatinExtendedText = (text) =>
  /[\u{0100}-\u{017F}]/u.test(text)

let memberSeq = 0
const mkMember = (generation, parentIds, name) => ({
  id: `p${++memberSeq}`,
  name,
  nickname: undefined,
  birthDate: '1990-01-01',
  gender: memberSeq % 2 === 0 ? 'male' : 'female',
  isAlive: true,
  generation,
  maritalStatus: 'married',
  parentIds,
})

/**
 * Synthetic single-root-couple tree, deterministic, target individual count
 * decided by the caller. Mimics the real store hydration data: parent
 * relations are filled in both directions (parentIds on the child,
 * childrenIds on the parent). Three special name slots are placed on
 * generation 2 (Javanese), generation 3 (Latin extended) and generation 4
 * (Balinese) so each script is exercised on a different layout row.
 */
const generatePosterTree = (targetCount, seed) => {
  const rng = mulberry32(seed)
  memberSeq = 0
  const members = []
  const byId = new Map()
  const addChild = (kid, parentIds) => {
    kid.parentIds = parentIds
    members.push(kid)
    byId.set(kid.id, kid)
    for (const pid of parentIds) {
      const parent = byId.get(pid)
      parent.childrenIds = [...(parent.childrenIds ?? []), kid.id]
    }
  }
  const root = mkMember(1, [], 'Purnama')
  const spouse = mkMember(1, [], 'Purnama')
  root.spouseId = spouse.id
  spouse.spouseId = root.id
  members.push(root, spouse)
  byId.set(root.id, root)
  byId.set(spouse.id, spouse)

  // Unicode name slots: ( name, target generation, already used )
  const slots = [
    { name: JAVANESE_NAME, generation: 2, used: false },
    { name: LATIN_EXTENDED_NAME, generation: 3, used: false },
    { name: BALINESE_NAME, generation: 4, used: false },
  ]

  const frontier = [root]
  while (members.length < targetCount && frontier.length > 0) {
    const node = frontier.shift()
    let kids = Math.floor(rng() * 4)
    if (frontier.length === 0 && kids === 0) kids = 1
    for (let i = 0; i < kids && members.length < targetCount; i++) {
      const gen = node.generation + 1
      const slot = slots.find((s) => !s.used && s.generation === gen)
      const kid = mkMember(
        gen,
        [],
        slot ? ((slot.used = true), slot.name) : `Purnama ${memberSeq + 1}`
      )
      addChild(kid, [node.id])
      frontier.push(kid)
    }
  }
  return members
}

// ---- Font bundle from disk (Node harness path) ------------------------

const readFontBundle = () => ({
  latin: new Uint8Array(
    readFileSync(join(FONTS_DIR, 'NotoSans', 'NotoSans-Regular.ttf'))
  ),
  javanese: new Uint8Array(
    readFileSync(join(FONTS_DIR, 'NotoSansJavanese', 'NotoSansJavanese-Regular.ttf'))
  ),
  balinese: new Uint8Array(
    readFileSync(join(FONTS_DIR, 'NotoSansBalinese', 'NotoSansBalinese-Regular.ttf'))
  ),
})

// ---- Structure verification via pdf-lib load back ----------------------

/**
 * FontDescriptor of a page font. pdf-lib subset TrueType fonts are Type0:
 * their descriptor sits in DescendantFonts[0] (CIDFontType2), not in the
 * parent dict.
 */
const findFontDescriptor = (font) => {
  // Typed lookups in pdf-lib throw when the object is absent, so use a plain
  // lookup and check instanceof ourselves.
  const direct = font.lookup(PDFName.of('FontDescriptor'))
  if (direct instanceof PDFDict) return direct
  const descendants = font.lookup(PDFName.of('DescendantFonts'))
  if (descendants instanceof PDFArray) {
    const first = descendants.lookup(0)
    if (first instanceof PDFDict) {
      const descriptor = first.lookup(PDFName.of('FontDescriptor'))
      if (descriptor instanceof PDFDict) return descriptor
    }
  }
  return undefined
}

/**
 * Page font inventory. pdf-lib 1.17.1 behaviour note: every drawText
 * registers a new resource-key ALIAS (a TODO in their library) pointing to
 * the same font object, so the key count can far exceed the font count.
 * Unique font programs are deduped by BaseFont name so the reported number
 * is honest.
 */
const pageFontInfo = (pdf) => {
  const resources = pdf.getPage(0).node.Resources()
  const fontValue = resources ? resources.lookup(PDFName.of('Font')) : undefined
  const fontDict = fontValue instanceof PDFDict ? fontValue : undefined
  if (!fontDict) return { aliases: 0, programs: new Set() }
  const programs = new Set()
  for (const [, value] of fontDict.entries()) {
    const font = value instanceof PDFRef ? pdf.context.lookup(value) : value
    if (!(font instanceof PDFDict)) continue
    const descriptor = findFontDescriptor(font)
    if (!descriptor || descriptor.lookup(PDFName.of('FontFile2')) == null) {
      continue
    }
    const baseFont = font.lookup(PDFName.of('BaseFont'))
    programs.add(baseFont ? baseFont.toString() : '/Unknown')
  }
  return { aliases: fontDict.entries().length, programs }
}

const verifyStructure = async (label, bytes, paper) => {
  section(`structure verification ${label}`)
  check(
    `${label}: byte size < 5 MB`,
    bytes.byteLength < MAX_BYTES,
    `${(bytes.byteLength / 1024).toFixed(1)} KB`
  )
  const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true })
  check(`${label}: exactly 1 page`, pdf.getPageCount() === 1, `pages=${pdf.getPageCount()}`)
  const { width, height } = pdf.getPage(0).getSize()
  const expectW = paper.widthMm * PT_PER_MM
  const expectH = paper.heightMm * PT_PER_MM
  check(
    `${label}: page width matches the paper`,
    Math.abs(width - expectW) < SIZE_TOL_PT,
    `${width.toFixed(2)} pt vs ${expectW.toFixed(2)} pt (${paper.kind} ${paper.widthMm} mm)`
  )
  check(
    `${label}: page height matches the paper`,
    Math.abs(height - expectH) < SIZE_TOL_PT,
    `${height.toFixed(2)} pt vs ${expectH.toFixed(2)} pt (${paper.kind} ${paper.heightMm} mm)`
  )
  const { aliases, programs } = pageFontInfo(pdf)
  const names = [...programs].join(', ')
  check(
    `${label}: at least 1 embedded font`,
    programs.size >= 1,
    `uniquePrograms=${programs.size} (keyAliases=${aliases}): ${names}`
  )
  check(
    `${label}: Javanese script font embedded`,
    [...programs].some((n) => n.includes('NotoSansJavanese'))
  )
  check(
    `${label}: Balinese script font embedded`,
    [...programs].some((n) => n.includes('NotoSansBalinese'))
  )
}

// ---- Main --------------------------------------------------------------

const main = async () => {
  console.log('verify-poster-pdf: S-10 U6 harness (dev-only)')
  rmSync(WORK_DIR, { recursive: true, force: true })
  mkdirSync(WORK_DIR, { recursive: true })

  const entry = join(WORK_DIR, 'entry.ts')
  writeFileSync(
    entry,
    [
      `export { buildPosterSpec } from '../../src/lib/poster/buildSpec.ts'`,
      `export { renderPosterPdf } from '../../src/lib/poster/renderer.ts'`,
      `export { ISO_PAPER_SIZES_MM, DEFAULT_PAPER_KIND } from '../../src/lib/poster/geometry.ts'`,
    ].join('\n')
  )

  const outfile = join(WORK_DIR, 'poster-render.bundle.mjs')
  try {
    await build({
      entryPoints: [entry],
      bundle: true,
      format: 'esm',
      platform: 'node',
      outfile,
      logLevel: 'silent',
    })
    const { buildPosterSpec, renderPosterPdf, ISO_PAPER_SIZES_MM, DEFAULT_PAPER_KIND } =
      await import(outfile)

    section('synthetic dataset')
    const members = generatePosterTree(42, 20260819)
    const generations = new Set(members.map((m) => m.generation))
    check('individual count > 30', members.length > 30, `count=${members.length}`)
    check('at least 3 generations', generations.size >= 3, `generations=${generations.size}`)
    check(
      'includes one Javanese script name',
      members.some((m) => isJavaneseText(m.name))
    )
    check(
      'includes one Latin extended diacritics name',
      members.some((m) => isLatinExtendedText(m.name))
    )
    check(
      'includes one Balinese script name (bonus)',
      members.some((m) => isBalineseText(m.name))
    )

    const fonts = readFontBundle()
    const cases = [
      { label: 'A4', kind: 'a4' },
      { label: 'A1 (default UI)', kind: DEFAULT_PAPER_KIND },
    ]
    for (const testCase of cases) {
      const paper = {
        kind: testCase.kind,
        widthMm: ISO_PAPER_SIZES_MM[testCase.kind][0],
        heightMm: ISO_PAPER_SIZES_MM[testCase.kind][1],
      }
      const spec = buildPosterSpec({
        members,
        paper,
        title: 'Purnama Family (harness)',
      })
      check(
        `spec ${testCase.label}: all individuals have positions`,
        spec.individuals.length === members.length &&
          Object.keys(spec.positions).length === members.length,
        `individuals=${spec.individuals.length}, positions=${Object.keys(spec.positions).length}`
      )
      check(
        `spec ${testCase.label}: connectors from parent to child exist`,
        spec.connectors.length > 0,
        `connectors=${spec.connectors.length}`
      )
      const { pdfBytes, warnings } = await renderPosterPdf(spec, { fonts })
      check(
        `render ${testCase.label}: no font warnings`,
        !warnings.some((w) => w.code === 'missing-font-glyphs'),
        `warnings=${warnings.length}`
      )
      await verifyStructure(testCase.label, pdfBytes, paper)
    }
  } finally {
    rmSync(WORK_DIR, { recursive: true, force: true })
  }

  console.log(
    `\nresult: ${passedCount} passed, ${failedCount} failed` +
      (failedCount === 0 ? ' (all assertions OK)' : ' (FAILURES PRESENT)')
  )
  if (failedCount > 0) process.exit(1)
}

main().catch((err) => {
  console.error('verify-poster-pdf crash:', err)
  process.exit(1)
})
