/**
 * Pointer interaction benchmark v452 (test-only, v447 phase 2).
 *
 * Measures the cost of processing pointer events (hover and drag) over family
 * graph data, the dominant cost before the React commit. The test environment
 * is pure node without a DOM: the PointerEvent constructor is not available in
 * node v20 (verified wake-318), so the harness has two paths:
 * a native PointerEvent when present (browser runner), otherwise a synthetic
 * Event with the pointer fields assigned via Object.assign and an explicit
 * type cast. The application tsconfig is not touched.
 *
 * Methodology follows v447: 100 measured frames per repetition, 3
 * repetitions per size, 3 warmup frames, User Timing mark/measure,
 * long task above 50 ms, fixed seed dataset (constant LCG seed)
 * so runs are comparable with the v447 baseline.
 */
import { describe, expect, it } from 'vitest';
import {
  buildPerfEdge,
  buildPerfNode,
} from '@/components/FamilyTree/__perf__/perf-graph-fixtures';
import {
  LONG_TASK_THRESHOLD_MS,
  runRenderBenchmark,
  type RenderBenchmarkResult,
} from './render-harness';

interface PerfGraph {
  nodes: ReturnType<typeof buildPerfNode>[];
  edges: ReturnType<typeof buildPerfEdge>[];
}

/**
 * Graph fixture branching three ways per generation, identical to the v447
 * baseline pattern (edges = nodes - 1) so pointer numbers are comparable with
 * the baseline render numbers.
 */
const buildLargeGraph = (total: number, prefix: string): PerfGraph => {
  const nodes: PerfGraph['nodes'] = [buildPerfNode(`${prefix}-0`, 0)];
  const edges: PerfGraph['edges'] = [];
  const parentIds: string[] = [`${prefix}-0`];
  const gens: number[] = [0];
  let next = 1;
  let cursor = 0;
  while (next < total) {
    const pid = parentIds[cursor];
    const pgen = gens[cursor];
    for (let k = 0; k < 3 && next < total; k += 1) {
      const id = `${prefix}-${next}`;
      nodes.push(buildPerfNode(id, pgen + 1, [pid]));
      edges.push(buildPerfEdge(`${prefix}-e${next}`, pid, id));
      parentIds.push(id);
      gens.push(pgen + 1);
      next += 1;
    }
    cursor += 1;
  }
  return { nodes, edges };
};

/**
 * Deterministic LCG (constant seed 42): pointer jump coordinates are
 * reproducible across runs and machines, a requirement for the delta comparison
 * before and after optimization.
 */
const makeRng = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

/** Minimal pointer fields read by the interaction pipeline. */
interface PointerInit {
  pointerId: number;
  pointerType: string;
  isPrimary: boolean;
  clientX: number;
  clientY: number;
  buttons: number;
}

type PointerEventLike = Event & PointerInit;

interface NativePointerEventCtor {
  new (type: string, init?: PointerInit): PointerEventLike;
}

/**
 * Two event construction paths: native when the runner provides
 * PointerEvent (browser), otherwise a synthetic Event in node (the constructor
 * is undefined in pure node v20). Cast via unknown, not a loose any.
 */
const createPointerEvent = (type: string, init: PointerInit): PointerEventLike => {
  const Ctor = (globalThis as unknown as { PointerEvent?: NativePointerEventCtor })
    .PointerEvent;
  if (typeof Ctor === 'function') {
    return new Ctor(type, init);
  }
  const ev = new Event(type) as unknown as PointerEventLike;
  Object.assign(ev, init);
  return ev;
};

/**
 * getCoalescedEvents guard: limited availability (MDN), the function must be
 * checked before being called. When present, the coalesced batch is also
 * processed (real pointer pipeline pattern); when absent, the single event.
 */
const coalescedOf = (ev: PointerEventLike): PointerEventLike[] => {
  const getter = (ev as unknown as {
    getCoalescedEvents?: () => PointerEventLike[];
  }).getCoalescedEvents;
  if (typeof getter === 'function') {
    const batch = getter.call(ev);
    return batch.length > 0 ? batch : [ev];
  }
  return [ev];
};

/** O(n) hit test: node nearest to the pointer coordinate (squared distance). */
const hitTestNearest = (graph: PerfGraph, x: number, y: number): number => {
  let best = -1;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < graph.nodes.length; i += 1) {
    const n = graph.nodes[i];
    const dx = n.position.x - x;
    const dy = n.position.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
};

/**
 * Hover pass for one frame: pointermove to a new coordinate, hit test, then
 * process the enter/leave handlers of the affected node (reads member data
 * fields, the lightweight UI handler cost pattern).
 */
const hoverFrame = (graph: PerfGraph, rng: () => number, state: { hovered: number; sink: number }): void => {
  const x = (rng() - 0.5) * 3000;
  const y = (rng() - 0.5) * 2400;
  const ev = createPointerEvent('pointermove', {
    pointerId: 1,
    pointerType: 'mouse',
    isPrimary: true,
    clientX: x,
    clientY: y,
    buttons: 0,
  });
  for (const c of coalescedOf(ev)) {
    const idx = hitTestNearest(graph, c.clientX, c.clientY);
    if (idx !== state.hovered) {
      state.hovered = idx;
      const node = graph.nodes[idx];
      if (node) {
        state.sink += node.data.member.generation;
        if (node.data.member.parentIds) state.sink += node.data.member.parentIds.length;
      }
    }
  }
};

/**
 * Drag pass for one frame: pointermove with a coordinate jump, the dragged
 * node position is updated, edges touching it are recomputed
 * (source and target id lengths, the layout recompute cost pattern).
 */
const dragFrame = (graph: PerfGraph, rng: () => number, dragged: number, sinkBox: { sink: number }): void => {
  const ev = createPointerEvent('pointermove', {
    pointerId: 1,
    pointerType: 'mouse',
    isPrimary: true,
    clientX: (rng() - 0.5) * 3000,
    clientY: (rng() - 0.5) * 2400,
    buttons: 1,
  });
  for (const c of coalescedOf(ev)) {
    const node = graph.nodes[dragged];
    if (node) {
      node.position.x = c.clientX;
      node.position.y = c.clientY;
    }
  }
  for (const edge of graph.edges) {
    if (edge.source === graph.nodes[dragged]?.id || edge.target === graph.nodes[dragged]?.id) {
      sinkBox.sink += edge.source.length + edge.target.length;
    }
  }
};

interface ScenResult {
  hover: RenderBenchmarkResult[];
  drag: RenderBenchmarkResult[];
}

const FRAMES = 100;
const REPETITIONS = 3;
const SEED = 42;

const logResult = (tag: string, rep: number, res: RenderBenchmarkResult): void => {
  const fmt = (v: number | null): string => (v === null ? 'n/a' : v.toFixed(4));
  console.log(
    `[v452] ${res.label} ${tag} rep${rep}: frames=${res.frameTimesMs.length} avg=${fmt(res.avgFrameMs)}ms p95=${fmt(res.p95FrameMs)}ms p99=${fmt(res.p99FrameMs)}ms longTask>${LONG_TASK_THRESHOLD_MS}ms=${res.longTaskCount} ts=${res.timestampSource}`
  );
};

const runScenario = async (total: number, prefix: string): Promise<ScenResult> => {
  const graph = buildLargeGraph(total, prefix);

  const hover: RenderBenchmarkResult[] = [];
  for (let rep = 1; rep <= REPETITIONS; rep += 1) {
    const rng = makeRng(SEED);
    const state = { hovered: -1, sink: 0 };
    const res = await runRenderBenchmark({
      label: `${prefix}-hover-r${rep}`,
      frames: FRAMES,
      renderFrame: () => hoverFrame(graph, rng, state),
    });
    logResult('hover', rep, res);
    hover.push(res);
  }

  const drag: RenderBenchmarkResult[] = [];
  for (let rep = 1; rep <= REPETITIONS; rep += 1) {
    const rng = makeRng(SEED + 1);
    const sinkBox = { sink: 0 };
    const dragged = hitTestNearest(graph, 0, 0);
    const res = await runRenderBenchmark({
      label: `${prefix}-drag-r${rep}`,
      frames: FRAMES,
      renderFrame: () => dragFrame(graph, rng, dragged, sinkBox),
    });
    logResult('drag', rep, res);
    drag.push(res);
  }

  return { hover, drag };
};

const expectSane = (res: RenderBenchmarkResult, frames: number): void => {
  expect(res.measureCount).toBe(frames);
  expect(res.frameTimesMs).toHaveLength(frames);
  for (const t of res.frameTimesMs) {
    expect(Number.isFinite(t)).toBe(true);
    expect(t).toBeGreaterThanOrEqual(0);
  }
  expect(res.frameTimesMs.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  expect(res.avgFrameMs).not.toBeNull();
  expect(res.p95FrameMs).not.toBeNull();
  expect(res.p99FrameMs).not.toBeNull();
};

describe('v452 pointer interaction benchmark [perf]', () => {
  it(
    'hover and drag 2000 nodes: ' +
      String(REPETITIONS) +
      ' repetitions x ' +
      String(FRAMES) +
      ' frames, sane statistics',
    async () => {
      const { hover, drag } = await runScenario(2000, 'v452-n2000');
      expect(hover).toHaveLength(REPETITIONS);
      expect(drag).toHaveLength(REPETITIONS);
      for (const r of hover) expectSane(r, FRAMES);
      for (const r of drag) expectSane(r, FRAMES);
    }
  );

  it(
    'hover and drag 5000 nodes: ' +
      String(REPETITIONS) +
      ' repetitions x ' +
      String(FRAMES) +
      ' frames, sane statistics',
    async () => {
      const { hover, drag } = await runScenario(5000, 'v452-n5000');
      expect(hover).toHaveLength(REPETITIONS);
      expect(drag).toHaveLength(REPETITIONS);
      for (const r of hover) expectSane(r, FRAMES);
      for (const r of drag) expectSane(r, FRAMES);
    }
  );

  it('event guard: synthetic and native paths equivalent, coalesced guard safe', async () => {
    const graph = buildLargeGraph(15, 'v452-guard');
    const ev = createPointerEvent('pointermove', {
      pointerId: 7,
      pointerType: 'pen',
      isPrimary: false,
      clientX: 12,
      clientY: 34,
      buttons: 1,
    });
    expect(ev.pointerId).toBe(7);
    expect(ev.pointerType).toBe('pen');
    expect(ev.clientX).toBe(12);
    expect(ev.clientY).toBe(34);
    expect(ev.type).toBe('pointermove');
    // Limited availability guard: whether the function exists or not, both are valid.
    const batch = coalescedOf(ev);
    expect(batch.length).toBeGreaterThanOrEqual(1);

    const rng = makeRng(SEED);
    const state = { hovered: -1, sink: 0 };
    const res = await runRenderBenchmark({
      label: 'v452-guard',
      frames: 5,
      renderFrame: () => hoverFrame(graph, rng, state),
    });
    expect(res.measureCount).toBe(5);
    expect(res.longTaskCount).toBe(0);
    expect(res.timestampSource).toBe('performance.now');
  });
});
