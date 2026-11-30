/**
 * Perf harness v177-i prep phase (test-only).
 *
 * Measures the cost of calling shouldOnlyRenderVisibleElements on
 * graph sizes 15 / 255 / 241 / 5000 as a baseline. The actual
 * React Flow render measurement follows in v177-ii via the browser
 * runner.
 */
import { describe, expect, it } from 'vitest';
import { shouldOnlyRenderVisibleElements } from '../generations/visibility';
import {
  buildHarnessAliases,
  buildHarnessBinary,
  buildHarnessWide,
} from './perf-graph-fixtures';

const HARNESS_ALIASES = buildHarnessAliases();
const HARNESS_BINARY = buildHarnessBinary();
const HARNESS_WIDE = buildHarnessWide();

const PERF_SIZES = [15, 255, 241, 5000];

const measureFrame = (count: number) => {
  performance.mark(`v177:start-${count}`);
  shouldOnlyRenderVisibleElements(count);
  performance.mark(`v177:end-${count}`);
  performance.measure(`v177:${count}`, `v177:start-${count}`, `v177:end-${count}`);
  return performance.getEntriesByName(`v177:${count}`).pop()?.duration ?? 0;
};

describe('FamilyTree perf harness (v177-i prep phase) [perf]', () => {
  it('three-harness contract per the v177-i specification', () => {
    expect(HARNESS_ALIASES.nodes).toHaveLength(15);
    expect(HARNESS_ALIASES.edges).toHaveLength(14);
    expect(HARNESS_BINARY.nodes).toHaveLength(255);
    expect(HARNESS_BINARY.edges).toHaveLength(254);
    expect(HARNESS_WIDE.nodes).toHaveLength(241);
    expect(HARNESS_WIDE.edges).toHaveLength(240);
  });

  it('threshold decision visibility: 499 off, 500 on, 0 off', () => {
    expect(shouldOnlyRenderVisibleElements(499)).toBe(false);
    expect(shouldOnlyRenderVisibleElements(500)).toBe(true);
    expect(shouldOnlyRenderVisibleElements(0)).toBe(false);
  });

  it('measurement baseline for four graph sizes is collected', () => {
    const samples: number[] = [];
    for (const size of PERF_SIZES) {
      samples.push(measureFrame(size));
    }
    expect(samples).toHaveLength(4);
    expect(samples.every((sample) => typeof sample === 'number' && sample >= 0)).toBe(true);
  });

  it('baseline decision report is printed and readable', () => {
    const samples: number[] = PERF_SIZES.map((size) => measureFrame(size));
    const report = samples.map(
      (duration, i) => `harness ${['15', '255', '241', '5000'][i]}: ${duration.toFixed(4)} ms`
    );
    console.log(`v177-i baseline:\n${report.join('\n')}`);
    expect(report.join('\n')).toContain('harness 15');
  });

  it('on/off experiment case with 241 nodes for the A/B design v177-ii', () => {
    // The A/B experiment live vs tail simulation follows in v177-ii: 241 nodes
    // is still below the 500 threshold so culling is off, while the hypothetical
    // 5000-node tail turns it on. Compare the live render result
    // with this tail-branch simulation before changing the threshold.
    expect(shouldOnlyRenderVisibleElements(241)).toBe(false);
    expect(shouldOnlyRenderVisibleElements(5000)).toBe(true);
  });
});
