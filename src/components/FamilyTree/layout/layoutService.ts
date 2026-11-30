/**
 * v458 phase 1: layout Web Worker client, one async API for callers.
 *
 * Features (anchors wake-324 research Evidence 1 and 4):
 * - feature detection: no typeof Worker yet, compute directly on the main
 *   thread (MDN Using Web Workers).
 * - official Vite pattern: new URL directly inside new Worker, static
 *   options, separate worker chunk in the production build.
 * - onerror fallback: the worker fails to load a chunk or crashes, all pending
 *   requests switch to main-thread compute, the workerFailed flag is permanent
 *   so it does not retry endlessly on a broken worker.
 * - timeout guard: no reply within 15 seconds, main-thread compute for that
 *   request, the worker is considered stuck.
 * - lifecycle: dispose() stops the worker (terminate) and resolves
 *   pending work through the main-thread path; the idle timer stops an empty
 *   worker so it does not hang, the next request creates a new one.
 * - plain-object payload only (layout-worker-protocol.ts) because React Flow
 *   nodes carry callbacks that cannot be structured-cloned.
 */
import { computeDagrePlan } from './dagrePlan';
import { computeTierPlan } from './tierPlan';
import type {
  DagrePlanDirection,
  DagrePlanResult,
} from './dagrePlan';
import type {
  TierPlanMemberInput,
  TierPlanResult,
} from './tierPlan';
import type {
  LayoutWorkerRequest,
  LayoutWorkerRequestInput,
  LayoutWorkerResponse,
} from './layout-worker-protocol';

const WORKER_TIMEOUT_MS = 15_000;
const IDLE_TERMINATE_MS = 30_000;

interface PendingEntry {
  resolve: (response: LayoutWorkerResponse) => void;
  timer: ReturnType<typeof setTimeout>;
  computeFallback: () => LayoutWorkerResponse;
  settled: boolean;
}

/**
 * Async layout service: the caller awaits a Promise of the layout plan result;
 * the worker vs main-thread path selection happens inside this class.
 */
class LayoutService {
  private worker: Worker | null = null;

  private pending = new Map<number, PendingEntry>();

  private nextRequestId = 1;

  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  /** The worker is proven broken (onerror): do not retry this session. */
  private workerFailed = false;

  /** Recorded true after at least one valid reply from the worker. */
  private workerResponded = false;

  private ensureWorker(): Worker | null {
    if (this.workerFailed) return null;
    if (this.worker) return this.worker;
    if (typeof Worker === 'undefined') {
      this.workerFailed = true;
      return null;
    }
    try {
      const worker = new Worker(
        new URL('./layout.worker.ts', import.meta.url),
        { type: 'module' }
      );
      worker.onmessage = (event: MessageEvent<LayoutWorkerResponse>) => {
        this.handleResponse(event.data);
      };
      worker.onerror = () => {
        this.handleWorkerFailure();
      };
      this.worker = worker;
      return worker;
    } catch {
      this.workerFailed = true;
      return null;
    }
  }

  /** The worker failed permanently: every pending request resolves via main-thread. */
  private handleWorkerFailure(): void {
    this.workerFailed = true;
    this.settleAllViaFallback();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  private settleAllViaFallback(): void {
    this.pending.forEach((entry) => {
      if (entry.settled) return;
      entry.settled = true;
      clearTimeout(entry.timer);
      entry.resolve(entry.computeFallback());
    });
    this.pending.clear();
  }

  private handleResponse(response: LayoutWorkerResponse): void {
    this.workerResponded = true;
    const entry = this.pending.get(response.requestId);
    if (!entry || entry.settled) return;
    entry.settled = true;
    clearTimeout(entry.timer);
    this.pending.delete(response.requestId);
    entry.resolve(response);
  }

  private requestViaWorker(
    payload: LayoutWorkerRequestInput,
    computeFallback: () => LayoutWorkerResponse
  ): Promise<LayoutWorkerResponse> {
    return new Promise<LayoutWorkerResponse>((resolve) => {
      const requestId = this.nextRequestId;
      this.nextRequestId += 1;
      const worker = this.ensureWorker();
      if (!worker) {
        resolve(computeFallback());
        return;
      }

      const timer = setTimeout(() => {
        // No reply ever arrives: this request resolves on the main thread.
        // A stuck worker is not killed here; the next onerror
        // severs it permanently. The next request is still tried via the worker.
        const entry = this.pending.get(requestId);
        if (!entry || entry.settled) return;
        entry.settled = true;
        this.pending.delete(requestId);
        resolve(computeFallback());
      }, WORKER_TIMEOUT_MS);

      this.pending.set(requestId, {
        resolve,
        timer,
        computeFallback,
        settled: false,
      });

      const message = { ...payload, requestId } as LayoutWorkerRequest;
      worker.postMessage(message);
    });
  }

  private touchIdleTimer(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (this.pending.size === 0 && this.worker) {
        this.worker.terminate();
        this.worker = null;
      }
    }, IDLE_TERMINATE_MS);
  }

  /** Tier layout (TB direction, default path for the initial load). */
  async computeTierLayout(members: TierPlanMemberInput[]): Promise<TierPlanResult> {
    this.touchIdleTimer();
    const computeFallback = (): LayoutWorkerResponse => {
      const result = computeTierPlan(members);
      return { kind: 'tier', requestId: -1, ...result };
    };
    const response = await this.requestViaWorker(
      { kind: 'tier', members },
      computeFallback
    );
    if (response.kind === 'tier') {
      return {
        positions: response.positions,
        tiers: response.tiers,
        familyGroups: response.familyGroups,
      };
    }
    return computeTierPlan(members);
  }

  /** Dagre layout (LR direction). */
  async computeDagreLayout(
    nodeIds: string[],
    edges: Array<{ source: string; target: string }>,
    direction: DagrePlanDirection
  ): Promise<DagrePlanResult> {
    this.touchIdleTimer();
    const computeFallback = (): LayoutWorkerResponse => {
      const result = computeDagrePlan(
        nodeIds.map((id) => ({ id })),
        edges,
        direction
      );
      return { kind: 'dagre', requestId: -1, positions: result.positions };
    };
    const response = await this.requestViaWorker(
      { kind: 'dagre', nodes: nodeIds, edges, direction },
      computeFallback
    );
    if (response.kind === 'dagre') {
      return { positions: response.positions };
    }
    return computeDagrePlan(
      nodeIds.map((id) => ({ id })),
      edges,
      direction
    );
  }

  /**
   * True when at least one compute was actually answered by the worker (not
   * a main-thread fallback). Used by the benchmark host as a path probe.
   */
  get respondedViaWorker(): boolean {
    return this.workerResponded;
  }

  /** Unmount/idle: stop the worker, pending requests settle on the main thread. */
  dispose(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    this.settleAllViaFallback();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}

export const layoutService = new LayoutService();
