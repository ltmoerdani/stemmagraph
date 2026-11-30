#!/usr/bin/env node
// Stemmagraph verify aggregator (S-15): runs the seven verification harnesses
// dev-only in sequence, forwards their output to the console, then closes with a
// passed/failed summary + assertion count per harness.
//
// The content of the older harnesses is unchanged. Assertion counts are taken
// by parsing the summary line each harness already prints:
//   - "N assertions passed, M failed" (gedcom70, gedzip70, privacy-export)
//   - "N passed, M failed" along with its prefix variations
//     (canvas-scale, poster-pdf, s14-repro, s14-roundtrip)
// Because the summary is always at the end of the output, the parser uses the
// LAST regex match, not the first.
//
// Exit code 0 only when all seven harnesses exit 0. A single failing harness
// does not stop the next one, so the summary stays complete.

import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))

const HARNESS = [
  'verify-gedcom70.mjs',
  'verify-gedzip70.mjs',
  'verify-privacy-export.mjs',
  'verify-canvas-scale.mjs',
  'verify-poster-pdf.mjs',
  'verify-s14-repro.mjs',
  'verify-s14-roundtrip.mjs',
]

const ASSERTION_SUMMARY =
  /(\d+) (?:assertions )?passed/g

function parseAssertionCount(output) {
  const matches = [...output.matchAll(ASSERTION_SUMMARY)]
  const last = matches[matches.length - 1]
  if (!last) return null
  return Number(last[1])
}

function runHarness(script) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [join(SCRIPT_DIR, script)], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    })
    let stdoutText = ''
    child.stdout.on('data', (chunk) => {
      stdoutText += chunk
      process.stdout.write(chunk)
    })
    child.stderr.on('data', (chunk) => {
      process.stderr.write(chunk)
    })
    child.on('error', (err) => {
      console.error(`run-verify-all: failed to run ${script}:`, err)
      resolve({ ok: false, assertions: null })
    })
    child.on('close', (code) => {
      resolve({ ok: code === 0, assertions: parseAssertionCount(stdoutText) })
    })
  })
}

async function main() {
  console.log('run-verify-all: running', HARNESS.length, 'harnesses in sequence')
  const results = []
  for (const script of HARNESS) {
    console.log(`\n### ${script} ###`)
    const result = await runHarness(script)
    results.push({ script, ...result })
  }

  console.log('\n=== run-verify-all summary ===')
  let failed = 0
  let totalAssertions = 0
  let counted = 0
  for (const { script, ok, assertions } of results) {
    const status = ok ? 'PASS' : 'FAIL'
    const count = assertions === null ? 'n/a' : String(assertions)
    console.log(`${status}  ${script.padEnd(28)} ${count} assertion`)
    if (!ok) failed += 1
    if (assertions !== null) {
      totalAssertions += assertions
      counted += 1
    }
  }
  console.log(
    `total: ${results.length - failed}/${results.length} harnesses passed,` +
      ` ${totalAssertions} assertions counted from ${counted} harnesses`
  )
  if (failed > 0) {
    console.error(`run-verify-all: ${failed} harnesses failed`)
    process.exit(1)
  }
  console.log('run-verify-all: OK')
}

main().catch((err) => {
  console.error('run-verify-all: crashed:', err && err.stack ? err.stack : err)
  process.exit(1)
})
