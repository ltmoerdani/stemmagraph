/**
 * Canvas benchmark stats util v442 (test-only, pure without DOM).
 *
 * Used by the Playwright runner v442 (initial load, drag/zoom FPS, baseline
 * p95 + frame-drop, memory median) and tested by vitest without a browser.
 * The p95 and FPS pattern follows canvas-drag-stats.ts; v442 additions:
 * frame-drop count, median, and percentage.
 */

/** 95th percentile rAF delta (ms), same semantics as the v177-ii runner. */
export const computeP95Delta = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.max(0, Math.ceil(sorted.length * 0.95) - 1);
  return sorted[idx] ?? 0;
};

/** Average FPS from a list of rAF deltas (ms); 0 when empty. */
export const computeFpsAvg = (deltas: number[]): number =>
  deltas.length > 0 ? 1000 / (deltas.reduce((a, b) => a + b, 0) / deltas.length) : 0;

/**
 * Number of frames exceeding the budget (ms). Default budget 32 ms
 * (half of 60 fps times two): a delta above it means rendering
 * at least half the normal rate, felt as stutter.
 */
export const computeFrameDrops = (values: number[], budgetMs = 32): number =>
  values.filter((v) => v > budgetMs).length;

/** Frame-drop percentage of the total samples; 0 when empty. */
export const computeFrameDropPct = (values: number[], budgetMs = 32): number =>
  values.length > 0 ? (computeFrameDrops(values, budgetMs) / values.length) * 100 : 0;

/** Median of a list of numbers; 0 when empty. */
export const computeMedian = (values: number[]): number => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

export interface BenchRunStats {
  scenario: 'load' | 'drag' | 'zoom' | 'hover-drag';
  nodes: number;
  mode?: 'on' | 'off';
  fpsAvg: number;
  p95DeltaMs: number;
  frameDrops: number;
  frameDropPct: number;
  samples: number;
}
