// v112 slice 3 (part C): the auto flush outbox decision when the connection returns.
// countOutbox is checked first: with no entries the function stays silent. With entries, the user
// is asked via deps.confirm; agreeing runs the flush, and failure
// or success is reported through onDone. The module-level inFlight guard (the
// slice 1b reconnect pattern) is taken before confirm so that concurrent
// calls yield exactly one confirm and one flush; the second caller
// returns without effect. The guard is released in finally.

export type AutoFlushDoneStatus = 'flushed' | 'failed' | 'declined';

export interface AutoFlushDeps {
  countOutbox: () => Promise<number>;
  confirm: (count: number) => Promise<boolean>;
  flush: () => Promise<void>;
  onDone?: (status: AutoFlushDoneStatus, remaining: number) => void;
}

// Module-level guard: one auto flush at a time for the whole application.
let inFlight = false;

export async function maybeAutoFlush(deps: AutoFlushDeps): Promise<void> {
  const count = await deps.countOutbox();

  // Empty outbox: no confirmation, no report, no state touched.
  if (count === 0) {
    return;
  }

  // A concurrent caller while another cycle is still running: return immediately.
  if (inFlight) {
    return;
  }
  inFlight = true;
  try {
    const ok = await deps.confirm(count);
    if (!ok) {
      deps.onDone?.('declined', count);
      return;
    }

    try {
      await deps.flush();
      deps.onDone?.('flushed', 0);
    } catch {
      deps.onDone?.('failed', count);
    }
  } finally {
    inFlight = false;
  }
}
