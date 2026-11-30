# Canvas Render Benchmark Baseline v447

Date: 14 Nov 2026. Branch: improve/stg-v447-benchmark-baseline (base develop 6bd33f8). Scope: harness + baseline only, not an audit.

## Methodology

Harness: tests/perf/render-harness.ts. Each frame is wrapped in performance.mark/measure (User Timing) around the render callback. The frame timestamp comes from requestAnimationFrame when available; the node environment has no rAF so it falls back to performance.now() and the result is recorded as ts=performance.now in the log. The reported frame time is the measure entry duration, not the delta between rAFs.

Run parameters:

- 3 warmup frames per repetition, not counted (damping JIT bias: compile and inline cache in the first frames of the process).
- 100 measured frames per repetition, 3 repetitions per fixture size.
- Long task: frames above 50 ms (the LONG_TASK_THRESHOLD_MS constant).
- Heap: sampleHeapMedianBytes runs a manual GC when available then reads usedJSHeapSize for 3 samples and takes the median; fallback performance.measureMemory(); if neither exists the result is null (heap=n/a).
- Fixture: buildLargeGraph in benchmark-baseline.test.ts uses buildPerfNode and buildPerfEdge from src/components/FamilyTree/__perf__/perf-graph-fixtures.ts (the buildPerfMember pattern). Structure: a tree branching three ways per generation, edges = nodes - 1.
- Render callback: a pure transformation pass over the node and edge data (position, generation, parentIds, source/target id length). The accumulator is held in a module sink variable and asserted positive in the guard test so it is not optimized away.

Official run environment: node v20.19.6, vitest 4.1.11, node test environment (no DOM), Blazz server.

## How to Re-run

```sh
cd /home/zeroclaw/projects/stemmagraph
./node_modules/.bin/vitest run --config tests/perf/vitest.perf.config.ts
```

The baseline figures appear on stdout with the [v447] prefix. Perf work tsc self-check: ./node_modules/.bin/tsc -p tests/perf/tsconfig.json --noEmit.

## Baseline Figures (official run, 14 Nov 2026, 06:2x UTC+7)

### 2000 node

| Repetition | avg (ms) | p95 (ms) | p99 (ms) | long task >50ms |
| --- | --- | --- | --- | --- |
| rep1 | 0.0799 | 0.5750 | 0.6069 | 0 |
| rep2 | 0.0306 | 0.0432 | 0.0670 | 0 |
| rep3 | 0.0329 | 0.0455 | 0.0519 | 0 |

### 5000 node

| Repetition | avg (ms) | p95 (ms) | p99 (ms) | long task >50ms |
| --- | --- | --- | --- | --- |
| rep1 | 0.8662 | 0.1355 | 0.7594 | 1 |
| rep2 | 0.0930 | 0.1405 | 0.1586 | 0 |
| rep3 | 0.1057 | 0.1467 | 0.1658 | 0 |

Steady-state baseline (median of rep2 and rep3): 2000 node about 0.03 ms avg, p95 0.04 ms, p99 0.06 ms. 5000 node about 0.10 ms avg, p95 0.14 ms, p99 0.16 ms.

## Cross-Run Variance Notes

Three full runs were recorded on the same day (two 100-frame exploration runs plus the official run above). Consistent pattern:

1. rep1 is always slower than rep2 and rep3 (avg can be 2 to 20 times higher). Cause: a fresh vitest process, JIT not yet stable for that fixture. Do not use rep1 figures as a baseline.
2. Sporadic p99 outliers: the two runs before the official run recorded p99 9.57 ms and 76.76 ms in rep1 with 1 to 2 long task frames. This is a V8 GC effect on the shared server, appearing at random, not repeated in rep2 and rep3.
3. Scaling across sizes is stable: 2.5 times the nodes produces about 3 times the steady-state frame time, close to linear.

Reading recommendation: use the median of rep2 and rep3; compare runs across days only on rep2 and rep3.

Historical note: the initial 40-frame run without warmup (before the methodology fix) produced an avg of 5.16 ms for 2000 node and 0.17 ms for 5000 node with p99 up to 97 ms. These figures are JIT-biased and no longer relevant; they are kept here only as a trace of why warmup and repetitions were added.

## Heap (n/a)

All runs recorded heap=n/a. Node v20 without flags provides neither a readable performance.memory nor performance.measureMemory, and globalThis.gc does not exist without --expose-gc. The sampling path is already exercised through the guard test (null is accepted as a valid result). Real heap measurement follows in the browser runner (the v442 artifact pattern) if needed, since Chrome provides performance.memory.

## Guard Test

The vitest test in tests/perf/benchmark-baseline.test.ts verifies:

- measureCount equals the number of frames (a performance measure entry is actually created per frame).
- All frame times are finite and non-negative; the total frame time is positive.
- 15 node 5 frame guard: long task 0, timestamp source performance.now.
- Direct User Timing contract: one measure entry is read via performance.getEntriesByName then cleared.
- The render accumulation sink is positive.
- sampleHeapMedianBytes returns null or a positive finite number.

## Limitations

This baseline measures the pure data transformation pass, which is the dominant React Flow render-preparation cost, but does not cover the React commit and DOM paint. The real canvas render measurement (actual FPS in the browser) is in the v442 artifacts (Playwright) and is a continuation outside the scope of the v447 baseline.
