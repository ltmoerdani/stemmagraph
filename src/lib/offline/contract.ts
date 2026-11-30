// Batch ops outbox endpoint contract (slice 2A, interface-only).
// This file ONLY defines the request/response shapes and error constants.
// The real server implementation follows in a separate goal.
import type { OutboxOpKind } from './outbox';

// Payload of one member operation inside the batch.
// kind follows the existing outbox operation types (member.add, member.update,
// member.remove); data is optional for the member.add/member.update needs.
export interface BatchOpPayload {
  kind: OutboxOpKind;
  memberId: string;
  data?: Record<string, unknown>;
}

// Body of the batch POST request: a set of ops sent together in one request.
export interface BatchOpsRequestBody {
  ops: BatchOpPayload[];
}

// Successful batch response.
// replay is true when the server re-answers the original response for the
// same key that already completed (idempotency key semantics, IETF draft-08).
// Clients use replay to know this is an old answer, not a new execution.
export interface BatchOpsSuccessResponse {
  applied: number;
  replay: boolean;
}

// Error body shape follows RFC 9457 application/problem+json.
export interface ProblemDetail {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
}

// 400: the Idempotency-Key header is missing or empty.
export const BATCH_ERR_MISSING_KEY = 400;

// 422: the key is reused for a different payload.
// The server compares payload fingerprints; same key + different payload = reject.
export const BATCH_ERR_KEY_REUSE = 422;

// 409: another request with the same key/context is still outstanding
// (concurrent outstanding). A final answer, NOT retried by the client.
// Only transport failures (network exceptions) are retried; 4xx/5xx
// are final answers from the server.
// The final conflict breaker stays on the server: existing LWW + revision,
// following putTreeLww in idb.ts (savedAt-based LWW + backup slot).
export const BATCH_ERR_CONCURRENT = 409;

// Description of the batch ops endpoint contract.
export interface BatchOpsContract {
  path: string;
  method: 'POST';
  idempotencyHeader: 'Idempotency-Key';
}

// Fixed contract: POST /api/trees/:treeId/members/batch with an
// Idempotency-Key header containing an RFC 9562 UUID per batch.
export const BATCH_OPS_CONTRACT: BatchOpsContract = {
  path: '/api/trees/:treeId/members/batch',
  method: 'POST',
  idempotencyHeader: 'Idempotency-Key',
};
