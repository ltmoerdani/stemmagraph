/**
 * Canvas render benchmark harness v447 (test-only).
 *
 * Follows the __perf__ v177-i infrastructure pattern: User Timing
 * (performance.mark/measure) around the render callback, frame time
 * distribution (average, p95, p99), long task count above 50 ms, and
 * usedJSHeapSize after a manual GC with three samples median when the API is available.
 *
 * Frame timestamps use requestAnimationFrame when present (the v177-ii
 * browser runner path). In a pure node environment rAF is not available so it
 * falls back to performance.now(); both paths are recorded in the result.
 */

/** Long task threshold per specification: 50 ms. */
export const LONG_TASK_THRESHOLD_MS = 50;

/** Heap sample count per specification: manual GC then read 3 samples. */
const HEAP_SAMPLES = 3;

/**
 * Frame timestamp: rAF when available, otherwise performance.now().
 * The value returned is in milliseconds (rAF gives a DOMHighResTimeStamp in ms).
 */
const nextFrameTimestamp = (): Promise<number> => {
  const raf = (
    globalThis as {
      requestAnimationFrame?: ((cb: (ts: number) => void) => number) | undefined;
    }
  ).requestAnimationFrame;
  if (typeof raf === 'function') {
    return new Promise((resolve) => raf((ts: number) => resolve(ts)));
  }
  return Promise.resolve(performance.now());
};

/** Median of a list of numbers; null when empty. */
export const computeMedian = (values: number[]): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** Percentile p (0..100) of a list of frame times; null when empty. */
export const computePercentile = (values: number[], p: number): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.max(0, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx] ?? null;
};

/** Average frame time; null when empty. */
export const computeAvg = (values: number[]): number | null => {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
};

interface MemoryLike {
  usedJSHeapSize: number;
}

/**
 * Sample usedJSHeapSize after a manual GC, median of three reads.
 * When performance.memory is absent (pure node), try
 * performance.measureMemory(); when both are absent, null.
 */
export const sampleHeapMedianBytes = async (): Promise<number | null> => {
  const perf = performance as Performance & {
    memory?: MemoryLike;
    measureMemory?: () => Promise<{ bytes: number }>;
  };
  const g = globalThis as { gc?: () => void };
  if (typeof perf.memory?.usedJSHeapSize === 'number') {
    g.gc?.();
    const samples: number[] = [];
    for (let i = 0; i < HEAP_SAMPLES; i += 1) {
      g.gc?.();
      samples.push(perf.memory.usedJSHeapSize);
    }
    return computeMedian(samples);
  }
  if (typeof perf.measureMemory === 'function') {
    try {
      g.gc?.();
      const result = await perf.measureMemory();
      return typeof result.bytes === 'number' ? result.bytes : null;
    } catch {
      return null;
    }
  }
  return null;
};

export interface RenderBenchmarkOptions {
  /** Unique name for the User Timing mark/measure. */
  label: string;
  /** Number of measured frames. */
  frames: number;
  /** Warmup frames that are not counted (default 3, dampens JIT bias). */
  warmupFrames?: number;
  /** Render callback measured every frame (synchronous). */
  renderFrame: () => void;
}

export interface RenderBenchmarkResult {
  label: string;
  frameTimesMs: number[];
  avgFrameMs: number | null;
  p95FrameMs: number | null;
  p99FrameMs: number | null;
  longTaskCount: number;
  measureCount: number;
  heapMedianBytes: number | null;
  timestampSource: 'requestAnimationFrame' | 'performance.now';
}

/**
 * Runs the benchmark: every frame is wrapped in a User Timing mark/measure
 * with the frame timestamp from rAF (performance.now() fallback). Frame
 * time = measure callback duration; long task = frame above 50 ms.
 * Warmup frames run first uncounted so the JIT cost
 * (compile, inline cache) does not bias the measured frames.
 */
export const runRenderBenchmark = async (
  opts: RenderBenchmarkOptions
): Promise<RenderBenchmarkResult> => {
  const rafProbe = (
    globalThis as { requestAnimationFrame?: unknown }
  ).requestAnimationFrame;
  const timestampSource: RenderBenchmarkResult['timestampSource'] =
    typeof rafProbe === 'function' ? 'requestAnimationFrame' : 'performance.now';

  const frameTimesMs: number[] = [];
  let measureCount = 0;

  // The first frame timestamp signals screen synchronization (browser path);
  // in node this fallback is simply performance.now().
  await nextFrameTimestamp();

  const warmup = opts.warmupFrames ?? 3;
  for (let i = 0; i < warmup; i += 1) {
    opts.renderFrame();
  }

  for (let i = 0; i < opts.frames; i += 1) {
    await nextFrameTimestamp();
    const startName = `${opts.label}:f${i}:start`;
    const endName = `${opts.label}:f${i}:end`;
    const measureName = `${opts.label}:f${i}`;
    performance.mark(startName);
    opts.renderFrame();
    performance.mark(endName);
    performance.measure(measureName, startName, endName);
    const entries = performance.getEntriesByName(measureName);
    const last = entries[entries.length - 1];
    if (last) {
      frameTimesMs.push(last.duration);
      measureCount += 1;
    }
  }

  // Clear the User Timing buffer so the next run does not pile up entries.
  for (let i = 0; i < opts.frames; i += 1) {
    performance.clearMarks(`${opts.label}:f${i}:start`);
    performance.clearMarks(`${opts.label}:f${i}:end`);
    performance.clearMeasures(`${opts.label}:f${i}`);
  }

  const heapMedianBytes = await sampleHeapMedianBytes();

  return {
    label: opts.label,
    frameTimesMs,
    avgFrameMs: computeAvg(frameTimesMs),
    p95FrameMs: computePercentile(frameTimesMs, 95),
    p99FrameMs: computePercentile(frameTimesMs, 99),
    longTaskCount: frameTimesMs.filter((t) => t > LONG_TASK_THRESHOLD_MS).length,
    measureCount,
    heapMedianBytes,
    timestampSource,
  };
};
