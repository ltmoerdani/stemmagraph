/**
 * v458 phase 1: layout worker request/response message contract.
 *
 * All types are plain and pass structured clone. The input payload is minimal
 * (id, name, generation, parentIds, spouseId, edges) per Evidence 2 of the
 * wake-324 research: a full React Flow node carries callbacks and would
 * trigger DataCloneError in postMessage.
 */
import type {
  TierPlanMemberInput,
  TierPlanResult,
} from './tierPlan';
import type {
  DagrePlanDirection,
  DagrePlanResult,
} from './dagrePlan';

export interface LayoutWorkerTierRequest {
  kind: 'tier';
  requestId: number;
  members: TierPlanMemberInput[];
}

export interface LayoutWorkerDagreRequest {
  kind: 'dagre';
  requestId: number;
  nodes: string[];
  edges: Array<{ source: string; target: string }>;
  direction: DagrePlanDirection;
}

export type LayoutWorkerRequest =
  | LayoutWorkerTierRequest
  | LayoutWorkerDagreRequest;

/** Distributive Omit: keeps the union, does not merge keys. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

/** Request without requestId (filled in by the service when sending). */
export type LayoutWorkerRequestInput = DistributiveOmit<
  LayoutWorkerRequest,
  'requestId'
>;

export type LayoutWorkerResponse =
  | ({ kind: 'tier'; requestId: number } & TierPlanResult)
  | ({ kind: 'dagre'; requestId: number } & DagrePlanResult);
