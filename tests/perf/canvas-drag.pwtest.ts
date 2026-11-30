/**
 * Canvas drag perf harness after edge memo v395 (test-only, Playwright runner).
 *
 * Measures average FPS and p95 rAF delta while dragging a single node for
 * 10 seconds on the generative 241 and 5000 node datasets, 3 runs per combination.
 * Methodology matches the v177-ii runner tests/perf/canvas-ab.pwtest.ts:
 * rAF sampling via collectFrameStats, host page tests/perf/host/canvas-drag.html
 * served by vite dev port 5201, the report written to docs/perf/canvas-drag-report.md
 * via afterAll.
 *
 * Edge memo S-04 phase i is now active in the build (MarriageEdge, ParentChildEdge,
 * SiblingEdge wrapped in React.memo). There is no on-off flag for edge memo;
 * the measurement represents the current build. The pan/zoom scenario is measured
 * in the same run as an internal comparison (AC2) so drag vs pan/zoom is
 * comparable within one report.
 *
 * GATE: this test is NOT run automatically by vitest (the vitest include pattern only
 * covers tests under src); the Playwright testMatch *.pwtest.ts avoids collisions.
 */
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { computeFpsAvg, computeP95Delta, type DragRunStats } from '../../src/components/FamilyTree/__perf__/canvas-drag-stats';

const HOST_URL = 'http://localhost:5201/tests/perf/host/canvas-drag.html';
const SAMPLE_MS = 10_000;
const RUNS = 3;
const DATASETS = [241, 5000] as const;
const DRAG_REPORT = path.resolve(process.cwd(), 'docs/perf/canvas-drag-report.md');
const AB_REPORT = path.resolve(process.cwd(), 'docs/perf/canvas-ab-report.md');

const collectFrameStats = async (page: Page, durationMs: number): Promise<{ deltas: number[] }> => {
  return page.evaluate(
    (dur) =>
      new Promise<{ deltas: number[] }>((resolve) => {
        const deltas: number[] = [];
        const start = performance.now();
        let last = start;
        const tick = (now: number) => {
          deltas.push(now - last);
          last = now;
          if (now - start < dur) {
            requestAnimationFrame(tick);
          } else {
            resolve({ deltas });
          }
        };
        requestAnimationFrame(tick);
      }),
    durationMs,
  );
};

const openHost = async (page: Page, nodes: number): Promise<void> => {
  await page.goto(`${HOST_URL}?nodes=${nodes}`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForFunction(() => (window as unknown as { __perfReady?: boolean }).__perfReady === true, {
    timeout: 60_000,
  });
};

/** Drag start point: the first node when found, otherwise the pane center. */
const grabPoint = async (page: Page): Promise<{ x: number; y: number } | null> => {
  const node = page.locator('.react-flow__node').first();
  const nodeBox = await node.boundingBox().catch(() => null);
  if (nodeBox) {
    return { x: nodeBox.x + nodeBox.width / 2, y: nodeBox.y + nodeBox.height / 2 };
  }
  const pane = page.locator('.react-flow__pane').first();
  const paneBox = await pane.boundingBox().catch(() => null);
  if (paneBox) {
    return { x: paneBox.x + paneBox.width / 2, y: paneBox.y + paneBox.height / 2 };
  }
  return null;
};

/** Drag one node continuously until the deadline, with small back and forth movement. */
const dragNodeContinuous = async (page: Page, durationMs: number): Promise<void> => {
  const start = await grabPoint(page);
  if (!start) return;
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  const deadline = Date.now() + durationMs;
  let i = 0;
  while (Date.now() < deadline) {
    const offset = i % 20 < 10 ? (i % 10) * 4 : (10 - (i % 10)) * 4;
    await page.mouse.move(start.x + offset, start.y + offset / 2, { steps: 2 });
    i += 1;
  }
  await page.mouse.up();
};

/** Pan the viewport in the pane then wheel zoom, back and forth continuously until the deadline. */
const panZoomContinuous = async (page: Page, durationMs: number): Promise<void> => {
  const pane = page.locator('.react-flow__pane').first();
  const box = await pane.boundingBox().catch(() => null);
  if (!box) return;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const deadline = Date.now() + durationMs;
  let phase = 0;
  while (Date.now() < deadline) {
    if (phase % 2 === 0) {
      // pan back and forth in the pane (viewport, not the node)
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      for (let i = 0; i < 10 && Date.now() < deadline; i += 1) {
        await page.mouse.move(cx + i * 6, cy + i * 3, { steps: 2 });
      }
      for (let i = 10; i > 0 && Date.now() < deadline; i -= 1) {
        await page.mouse.move(cx + i * 6, cy + i * 3, { steps: 2 });
      }
      await page.mouse.up();
    } else {
      // zoom in then zoom out via wheel
      for (let i = 0; i < 10 && Date.now() < deadline; i += 1) {
        await page.mouse.wheel(0, 120);
      }
      for (let i = 0; i < 10 && Date.now() < deadline; i += 1) {
        await page.mouse.wheel(0, -120);
      }
    }
    phase += 1;
  }
};

const allStats: DragRunStats[] = [];

/** Average FPS for one scenario and dataset combination; null when empty. */
const avg = (scenario: DragRunStats['scenario'], nodes: number): number | null => {
  const rows = allStats.filter((s) => s.scenario === scenario && s.nodes === nodes);
  return rows.length > 0 ? rows.reduce((a, b) => a + b.fpsAvg, 0) / rows.length : null;
};

for (const nodes of DATASETS) {
  test.describe(`canvas drag v395 ${nodes} nodes`, () => {
    test(`drag and panzoom fps, ${RUNS} runs`, async ({ page }) => {
      // 6 runs x 10 s interaction + loading the 5000 node dataset host: needs more than the default 120 s
      test.setTimeout(600_000);
      await openHost(page, nodes);
      for (let run = 0; run < RUNS; run += 1) {
        const evalPromise = collectFrameStats(page, SAMPLE_MS);
        // drag a single node for 10 seconds, rAF sampling active throughout the interaction
        await dragNodeContinuous(page, SAMPLE_MS);
        const { deltas } = await evalPromise;
        allStats.push({
          scenario: 'drag',
          nodes,
          fpsAvg: computeFpsAvg(deltas),
          p95DeltaMs: computeP95Delta(deltas),
        });
        expect(deltas.length).toBeGreaterThan(0);
      }
      for (let run = 0; run < RUNS; run += 1) {
        const evalPromise = collectFrameStats(page, SAMPLE_MS);
        // pan/zoom internal comparison in the same run (AC2), current build
        await panZoomContinuous(page, SAMPLE_MS);
        const { deltas } = await evalPromise;
        allStats.push({
          scenario: 'panzoom',
          nodes,
          fpsAvg: computeFpsAvg(deltas),
          p95DeltaMs: computeP95Delta(deltas),
        });
        expect(deltas.length).toBeGreaterThan(0);
      }
    });
  });
}

test.afterAll(async () => {
  if (allStats.length === 0) return;

  let refLines: string[] = [];
  let refAvailable = false;
  try {
    const ab = fs.readFileSync(AB_REPORT, 'utf8');
    refLines = ab.split('\n').filter((l) => l.startsWith('| on ') || l.startsWith('| off '));
    refAvailable = refLines.length > 0;
  } catch {
    refAvailable = false;
  }

  const lines: string[] = [
    '# Canvas Drag Report after Edge Memo v395 (S-04 phase ii)',
    '',
    `Date: ${new Date().toISOString()}`,
    `Samples: ${SAMPLE_MS / 1000} seconds per run, ${RUNS} runs per combination, single node drag interaction for 10 seconds.`,
    'Condition: current build with edge memo S-04 phase i active (no on-off flag, non-goal).',
    '',
    '## Results per dataset and scenario',
    '',
    '| Scenario | Node | Average FPS | p95 rAF delta (ms) |',
    '|---|---|---|---|',
  ];
  for (const s of allStats) {
    lines.push(`| ${s.scenario} | ${s.nodes} | ${s.fpsAvg.toFixed(2)} | ${s.p95DeltaMs.toFixed(2)} |`);
  }

  lines.push('');
  lines.push('## Cross-reference to the v177-ii numbers');
  lines.push('');
  lines.push(
    'WARNING: the numbers below are a CROSS-RUN REFERENCE, not a strict A/B. Edge memo has no on-off flag and none was created (non-goal); the run conditions come from different sessions so the difference may come from environment noise.',
  );
  lines.push('');
  if (refAvailable) {
    lines.push('| Mode | Node | Average FPS | p95 rAF delta (ms) |');
    lines.push('|---|---|---|---|');
    for (const l of refLines) lines.push(l.trim());
  } else {
    lines.push('The v177-ii report docs/perf/canvas-ab-report.md could not be read during this run; no reference available.');
  }

  lines.push('');
  lines.push('## Direct drag vs pan/zoom comparison (same-run internal comparison)');
  lines.push('');
  lines.push('| Node | Drag FPS | Pan/zoom FPS | Difference (drag minus pan/zoom) |');
  lines.push('|---|---|---|---|');
  for (const nodes of DATASETS) {
    const d = avg('drag', nodes);
    const p = avg('panzoom', nodes);
    if (d === null || p === null) continue;
    lines.push(`| ${nodes} | ${d.toFixed(2)} | ${p.toFixed(2)} | ${(d - p).toFixed(2)} |`);
  }

  lines.push('');
  lines.push('## Conclusion');
  lines.push('');
  const parseRef = (nodes: number): number[] =>
    refLines
      .filter((l) => l.includes(`| ${nodes} |`))
      .map((l) => Number(l.split('|')[3]?.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
  for (const nodes of DATASETS) {
    const d = avg('drag', nodes);
    const refs = parseRef(nodes);
    if (d === null) continue;
    if (refs.length === 0) {
      lines.push(`- ${nodes} nodes: average drag ${d.toFixed(2)} fps; the v177-ii reference is unavailable, so no cross-run conclusion can be drawn.`);
      continue;
    }
    const refMin = Math.min(...refs);
    const refMax = Math.max(...refs);
    if (d >= refMin && d <= refMax) {
      lines.push(
        `- ${nodes} nodes: average drag ${d.toFixed(2)} fps sits INSIDE the v177-ii reference range (${refMin.toFixed(2)} to ${refMax.toFixed(2)}). The delta is below noise; there is no evidence of a drag performance change in the current build.`,
      );
    } else if (d > refMax) {
      lines.push(
        `- ${nodes} nodes: drag ${d.toFixed(2)} fps is ABOVE the reference range (${refMin.toFixed(2)} to ${refMax.toFixed(2)}); most likely session variation, not an improvement claim.`,
      );
    } else {
      lines.push(
        `- ${nodes} nodes: drag ${d.toFixed(2)} fps is BELOW the reference range (${refMin.toFixed(2)} to ${refMax.toFixed(2)}); rerun to confirm before concluding a regression.`,
      );
    }
  }

  fs.mkdirSync(path.dirname(DRAG_REPORT), { recursive: true });
  fs.writeFileSync(DRAG_REPORT, `${lines.join('\n')}\n`);
});
