/**
 * Canvas perf harness stats util v395 (test-only, pure without DOM).
 *
 * Extracted from the canvas-ab.pwtest.ts v177-ii runner pattern so the
 * p95, average FPS, and report format logic can be tested by vitest without a browser.
 * Shared by the Playwright runner tests/perf/canvas-drag.pwtest.ts
 * and the vitest suite in this folder.
 */

/** The 95th percentile rAF delta, same semantics as the v177-ii runner. */
export const computeP95Delta = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.max(0, Math.ceil(sorted.length * 0.95) - 1);
  return sorted[idx] ?? 0;
};

/** Average FPS from a list of rAF deltas (ms); 0 when empty. */
export const computeFpsAvg = (deltas: number[]): number =>
  deltas.length > 0 ? 1000 / (deltas.reduce((a, b) => a + b, 0) / deltas.length) : 0;

export interface DragRunStats {
  scenario: 'drag' | 'panzoom';
  nodes: number;
  fpsAvg: number;
  p95DeltaMs: number;
}
