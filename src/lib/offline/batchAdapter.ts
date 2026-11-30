// v112 slice 3 (part B): client implementation of the slice 2A batch ops contract.
// The sender posts a set of outbox entries as one batch POST to the
// BATCH_OPS_CONTRACT endpoint with the Idempotency-Key header = batchKey.
//
// Error rules follow docs/offline/batch-ops-contract.md:
// - 2xx response: resolve, the batch counts as successful.
// - 400/422/409 response: throw a contract-labelled Error, a final answer from
//   the server, and the caller must not retry.
// - 5xx and other statuses: also final answers; the error is named
//   ContractError (the CONTRACT_ERROR_NAME constant from flush.ts) so that
//   isContractError in flushOutbox does not treat it as a transport failure.
// - Transport failure (fetch reject): throw a plain Error, and the caller may
//   retry in the next cycle.
// There is no internal retry in this module; retry is the caller's decision
// (flushOutbox stops the flush on the first throw, the next cycle
// replays from the outbox, and at-least-once semantics are preserved).
import { BATCH_OPS_CONTRACT } from './contract';
import type { BatchOpPayload, BatchOpsRequestBody } from './contract';
import type { OutboxEntry } from './outbox';
import { CONTRACT_ERROR_NAME } from './flush';
import { useFamilyStore } from '../../store/familyStore';

export interface BatchAdapterDeps {
  fetchImpl?: typeof fetch;
  origin?: string;
}

/** Contract error label: the caller can distinguish a final server answer from a transport failure. */
export const BATCH_CONTRACT_ERROR_LABEL = 'batch_ops_contract_error';

function resolveTreeId(): string {
  const treeId = useFamilyStore.getState().currentFamilyTreeId;
  if (!treeId) {
    throw new Error('batch sender: no active treeId available');
  }
  return treeId;
}

export function createBatchSender(
  deps: BatchAdapterDeps = {},
): (entries: OutboxEntry[], batchKey: string) => Promise<void> {
  const fetchImpl = deps.fetchImpl ?? fetch.bind(globalThis);
  const origin = deps.origin ?? '';

  return async (entries: OutboxEntry[], batchKey: string): Promise<void> => {
    const treeId = resolveTreeId();
    const path = BATCH_OPS_CONTRACT.path.replace(':treeId', encodeURIComponent(treeId));
    const url = `${origin}${path}`;

    const ops: BatchOpPayload[] = entries.map((entry) => ({
      kind: entry.kind,
      memberId: entry.memberId,
      ...(entry.data !== undefined ? { data: entry.data } : {}),
    }));
    const body: BatchOpsRequestBody = { ops };

    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: BATCH_OPS_CONTRACT.method,
        headers: {
          [BATCH_OPS_CONTRACT.idempotencyHeader]: batchKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    } catch (cause) {
      // Transport failure: the caller may retry in the next cycle.
      throw new Error(`batch sender: network failure (${String(cause)})`);
    }

    if (response.ok) {
      return;
    }

    if (
      response.status === 400 ||
      response.status === 422 ||
      response.status === 409
    ) {
      // Final server answer (missing key, key reuse, concurrent outstanding).
      // The ContractError name (the flush.CONTRACT_ERROR_NAME constant) makes
      // isContractError in flush.ts recognize the final answer so it is not
      // retried as a transport failure (AC2 GOAL v113).
      const error = new Error(`${BATCH_CONTRACT_ERROR_LABEL}: status ${response.status}`);
      error.name = CONTRACT_ERROR_NAME;
      throw error;
    }

    // 5xx and other statuses: also final answers per the contract, not retried internally.
    const error = new Error(`batch sender: failed response with status ${response.status}`);
    error.name = CONTRACT_ERROR_NAME;
    throw error;
  };
}
