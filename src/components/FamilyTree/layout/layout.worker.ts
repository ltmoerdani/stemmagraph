/**
 * v458 phase 1: layout Web Worker entry point.
 *
 * The worker receives plain requests (layout-worker-protocol.ts), runs the
 * pure compute (tierPlan.ts / dagrePlan.ts), and replies with a plain result.
 * No DOM access, no callbacks, no state between messages: the compute is
 * stateless, the dagre graph is created fresh per message (see dagrePlan.ts).
 *
 * Type note: the app tsconfig uses the DOM lib, not WebWorker, so the worker
 * context is declared minimally locally (not a webworker lib reference)
 * so that tsc does not clash self Window vs WorkerGlobalScope.
 */
import { computeDagrePlan } from './dagrePlan';
import { computeTierPlan } from './tierPlan';
import type {
  LayoutWorkerRequest,
  LayoutWorkerResponse,
} from './layout-worker-protocol';

/** Minimal dedicated worker context used by this file. */
interface WorkerContext {
  onmessage: ((event: MessageEvent<LayoutWorkerRequest>) => void) | null;
  postMessage(message: LayoutWorkerResponse): void;
}

const ctx = self as unknown as WorkerContext;

ctx.onmessage = (event: MessageEvent<LayoutWorkerRequest>) => {
  const request = event.data;

  if (request.kind === 'tier') {
    const result = computeTierPlan(request.members);
    const response: LayoutWorkerResponse = {
      kind: 'tier',
      requestId: request.requestId,
      positions: result.positions,
      tiers: result.tiers,
      familyGroups: result.familyGroups,
    };
    ctx.postMessage(response);
    return;
  }

  if (request.kind === 'dagre') {
    const result = computeDagrePlan(
      request.nodes.map((id) => ({ id })),
      request.edges,
      request.direction
    );
    const response: LayoutWorkerResponse = {
      kind: 'dagre',
      requestId: request.requestId,
      positions: result.positions,
    };
    ctx.postMessage(response);
  }
};

export {};
