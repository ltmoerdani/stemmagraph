// v112 slice 3: unit tests for maybeAutoFlush (part C).
// Node environment, all deps in-memory, the reconnect.test.ts pattern
// (async flush uses a macrotask setTimeout 0, with no fake timers).
import { describe, expect, it, vi } from 'vitest';
import { maybeAutoFlush } from './autoFlush';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('maybeAutoFlush', () => {
  it('(1) count 0: returns quietly, confirm is not called', async () => {
    const countOutbox = vi.fn().mockResolvedValue(0);
    const confirm = vi.fn().mockResolvedValue(true);
    const flush = vi.fn().mockResolvedValue(undefined);
    const onDone = vi.fn();

    await maybeAutoFlush({ countOutbox, confirm, flush, onDone });

    expect(countOutbox).toHaveBeenCalledTimes(1);
    expect(confirm).not.toHaveBeenCalled();
    expect(flush).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('(2) confirmation declined: onDone declined, the outbox is untouched (flush is not called)', async () => {
    const countOutbox = vi.fn().mockResolvedValue(3);
    const confirm = vi.fn().mockResolvedValue(false);
    const flush = vi.fn().mockResolvedValue(undefined);
    const onDone = vi.fn();

    await maybeAutoFlush({ countOutbox, confirm, flush, onDone });

    expect(confirm).toHaveBeenCalledWith(3);
    expect(flush).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledWith('declined', 3);
  });

  it('(3) confirmation accepted: flush is called, onDone flushed 0', async () => {
    const countOutbox = vi.fn().mockResolvedValue(2);
    const confirm = vi.fn().mockResolvedValue(true);
    const flush = vi.fn().mockResolvedValue(undefined);
    const onDone = vi.fn();

    await maybeAutoFlush({ countOutbox, confirm, flush, onDone });

    expect(flush).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith('flushed', 0);
  });

  it('(4) flush throws: onDone failed with the initial count', async () => {
    const countOutbox = vi.fn().mockResolvedValue(4);
    const confirm = vi.fn().mockResolvedValue(true);
    const flush = vi.fn().mockRejectedValue(new Error('network down'));
    const onDone = vi.fn();

    await maybeAutoFlush({ countOutbox, confirm, flush, onDone });

    expect(flush).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith('failed', 4);
  });

  it('(5) concurrent double invoke: only one confirm and one flush (inFlight guard)', async () => {
    // Object holder: a `let` would be narrowed by TS to null because the assignment
    // happens inside the promise executor, not on the main flow.
    const gate: { release: ((ok: boolean) => void) | null } = { release: null };
    const confirmGate = new Promise<boolean>((res) => {
      gate.release = res;
    });

    const countOutbox = vi.fn().mockResolvedValue(5);
    const confirm = vi.fn().mockReturnValue(confirmGate);
    const flush = vi.fn().mockResolvedValue(undefined);
    const onDone = vi.fn();

    const first = maybeAutoFlush({ countOutbox, confirm, flush, onDone });
    const second = maybeAutoFlush({ countOutbox, confirm, flush, onDone });

    await tick();
    expect(confirm).toHaveBeenCalledTimes(1);

    gate.release?.(true);
    await Promise.all([first, second]);

    expect(confirm).toHaveBeenCalledTimes(1);
    expect(flush).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith('flushed', 0);

    // Guard released: the next cycle runs as usual.
    await maybeAutoFlush({ countOutbox, confirm, flush, onDone });
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(flush).toHaveBeenCalledTimes(2);
  });
});
