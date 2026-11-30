// v111 slice 1b: unit tests for subscribeReconnectRefresh.
// Node environment (vitest.config.ts): window and navigator are stubbed
// via vi.stubGlobal, the online event is triggered manually, and async flush uses a
// macrotask setTimeout 0 (the idb.test.ts pattern), with no fake timers.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { subscribeReconnectRefresh } from './reconnect';

describe('subscribeReconnectRefresh', () => {
  beforeEach(() => {
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('navigator', { onLine: true });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('(a) server newer: refreshMembers is called, onStatus refreshed', async () => {
    const getLocalTree = vi.fn().mockResolvedValue({ savedAt: 100 });
    const getServerTree = vi.fn().mockResolvedValue({ savedAt: 200 });
    const refreshMembers = vi.fn().mockResolvedValue(undefined);
    const onStatus = vi.fn();

    const unsub = subscribeReconnectRefresh({
      getLocalTree,
      getServerTree,
      refreshMembers,
      onStatus,
    });

    window.dispatchEvent(new Event('online'));
    await new Promise((r) => setTimeout(r, 0));

    expect(refreshMembers).toHaveBeenCalledWith('active');
    expect(onStatus).toHaveBeenCalledWith('refreshed', 'active');
    unsub();
  });

  it('(b) local newer: refreshMembers is not called, onStatus kept', async () => {
    const getLocalTree = vi.fn().mockResolvedValue({ savedAt: 300 });
    const getServerTree = vi.fn().mockResolvedValue({ savedAt: 200 });
    const refreshMembers = vi.fn().mockResolvedValue(undefined);
    const onStatus = vi.fn();

    const unsub = subscribeReconnectRefresh({
      getLocalTree,
      getServerTree,
      refreshMembers,
      onStatus,
    });

    window.dispatchEvent(new Event('online'));
    await new Promise((r) => setTimeout(r, 0));

    expect(refreshMembers).not.toHaveBeenCalled();
    expect(onStatus).toHaveBeenCalledWith('kept', 'active');
    unsub();
  });

  it('(c) getLocalTree null: no side effects, no crash', async () => {
    const getLocalTree = vi.fn().mockResolvedValue(null);
    const getServerTree = vi.fn();
    const refreshMembers = vi.fn();
    const onStatus = vi.fn();

    const unsub = subscribeReconnectRefresh({
      getLocalTree,
      getServerTree,
      refreshMembers,
      onStatus,
    });

    window.dispatchEvent(new Event('online'));
    await new Promise((r) => setTimeout(r, 0));

    expect(getServerTree).not.toHaveBeenCalled();
    expect(refreshMembers).not.toHaveBeenCalled();
    expect(onStatus).not.toHaveBeenCalled();
    unsub();
  });

  it('(d) getServerTree rejects: offline_still, no writes', async () => {
    const getLocalTree = vi.fn().mockResolvedValue({ savedAt: 100 });
    const getServerTree = vi.fn().mockRejectedValue(new Error('network error'));
    const refreshMembers = vi.fn();
    const onStatus = vi.fn();

    const unsub = subscribeReconnectRefresh({
      getLocalTree,
      getServerTree,
      refreshMembers,
      onStatus,
    });

    window.dispatchEvent(new Event('online'));
    await new Promise((r) => setTimeout(r, 0));

    expect(onStatus).toHaveBeenCalledWith('offline_still', 'active');
    expect(refreshMembers).not.toHaveBeenCalled();
    unsub();
  });

  it('(e) unsubscribe while in flight: no side effects after resolve', async () => {
    // Object holder: a `let` would be narrowed by TS to null because the assignment
    // happens inside the promise executor, not on the main flow.
    const server: { resolve: ((val: { savedAt: number }) => void) | null } = { resolve: null };
    const deferredServer = new Promise<{ savedAt: number }>((res) => {
      server.resolve = res;
    });

    const getLocalTree = vi.fn().mockResolvedValue({ savedAt: 100 });
    const getServerTree = vi.fn().mockReturnValue(deferredServer);
    const refreshMembers = vi.fn().mockResolvedValue(undefined);
    const onStatus = vi.fn();

    const unsub = subscribeReconnectRefresh({
      getLocalTree,
      getServerTree,
      refreshMembers,
      onStatus,
    });

    window.dispatchEvent(new Event('online'));
    await new Promise((r) => setTimeout(r, 0));

    unsub();

    server.resolve?.({ savedAt: 200 });
    await new Promise((r) => setTimeout(r, 0));

    expect(refreshMembers).not.toHaveBeenCalled();
    expect(onStatus).not.toHaveBeenCalled();
  });

  it('(f) two online events in a row: exactly one getServerTree call', async () => {
    let serverCalls = 0;
    const getLocalTree = vi.fn().mockResolvedValue({ savedAt: 100 });
    const getServerTree = vi.fn().mockImplementation(async () => {
      serverCalls++;
      await new Promise((r) => setTimeout(r, 10));
      return { savedAt: 200 };
    });
    const refreshMembers = vi.fn().mockResolvedValue(undefined);
    const onStatus = vi.fn();

    const unsub = subscribeReconnectRefresh({
      getLocalTree,
      getServerTree,
      refreshMembers,
      onStatus,
    });

    window.dispatchEvent(new Event('online'));
    window.dispatchEvent(new Event('online'));

    await new Promise((r) => setTimeout(r, 30));

    expect(serverCalls).toBe(1);
    unsub();
  });

  it('(g) onLine true fallback when subscribing without dispatch: refresh runs', async () => {
    const getLocalTree = vi.fn().mockResolvedValue({ savedAt: 100 });
    const getServerTree = vi.fn().mockResolvedValue({ savedAt: 200 });
    const refreshMembers = vi.fn().mockResolvedValue(undefined);
    const onStatus = vi.fn();

    const unsub = subscribeReconnectRefresh({
      getLocalTree,
      getServerTree,
      refreshMembers,
      onStatus,
    });

    await new Promise((r) => setTimeout(r, 0));

    expect(refreshMembers).toHaveBeenCalledWith('active');
    expect(onStatus).toHaveBeenCalledWith('refreshed', 'active');
    unsub();
  });

  it('(h) onLine false fallback when subscribing: nothing happens, then an online dispatch: refresh runs', async () => {
    vi.stubGlobal('navigator', { onLine: false });

    const getLocalTree = vi.fn().mockResolvedValue({ savedAt: 100 });
    const getServerTree = vi.fn().mockResolvedValue({ savedAt: 200 });
    const refreshMembers = vi.fn().mockResolvedValue(undefined);
    const onStatus = vi.fn();

    const unsub = subscribeReconnectRefresh({
      getLocalTree,
      getServerTree,
      refreshMembers,
      onStatus,
    });

    await new Promise((r) => setTimeout(r, 0));
    expect(refreshMembers).not.toHaveBeenCalled();

    window.dispatchEvent(new Event('online'));
    await new Promise((r) => setTimeout(r, 0));

    expect(refreshMembers).toHaveBeenCalledWith('active');
    unsub();
  });

  it('(i) multiple trees: one failing tree does not stop the others', async () => {
    const listTreeNames = vi.fn().mockResolvedValue(['a', 'b']);
    const getLocalTree = vi.fn().mockImplementation(async (name: string) => {
      if (name === 'a') throw new Error('db error');
      return { savedAt: 100 };
    });
    const getServerTree = vi.fn().mockResolvedValue({ savedAt: 200 });
    const refreshMembers = vi.fn().mockResolvedValue(undefined);
    const onStatus = vi.fn();

    const unsub = subscribeReconnectRefresh({
      getLocalTree,
      getServerTree,
      refreshMembers,
      onStatus,
      listTreeNames,
    });

    window.dispatchEvent(new Event('online'));
    await new Promise((r) => setTimeout(r, 0));

    expect(refreshMembers).toHaveBeenCalledWith('b');
    expect(onStatus).toHaveBeenCalledWith('refreshed', 'b');
    unsub();
  });

  it('(j) local savedAt exactly the same as server: kept', async () => {
    const getLocalTree = vi.fn().mockResolvedValue({ savedAt: 200 });
    const getServerTree = vi.fn().mockResolvedValue({ savedAt: 200 });
    const refreshMembers = vi.fn();
    const onStatus = vi.fn();

    const unsub = subscribeReconnectRefresh({
      getLocalTree,
      getServerTree,
      refreshMembers,
      onStatus,
    });

    window.dispatchEvent(new Event('online'));
    await new Promise((r) => setTimeout(r, 0));

    expect(refreshMembers).not.toHaveBeenCalled();
    expect(onStatus).toHaveBeenCalledWith('kept', 'active');
    unsub();
  });

  it('(k) the server has no tree: onTreeMissing is called, the snapshot may be discarded', async () => {
    const getLocalTree = vi.fn().mockResolvedValue({ savedAt: 200 });
    const getServerTree = vi.fn().mockResolvedValue(null);
    const refreshMembers = vi.fn();
    const onStatus = vi.fn();
    const onTreeMissing = vi.fn().mockResolvedValue(undefined);

    const unsub = subscribeReconnectRefresh({
      getLocalTree,
      getServerTree,
      refreshMembers,
      onStatus,
      onTreeMissing,
    });

    window.dispatchEvent(new Event('online'));
    await new Promise((r) => setTimeout(r, 0));

    expect(onTreeMissing).toHaveBeenCalledWith('active');
    expect(onStatus).toHaveBeenCalledWith('kept', 'active');
    expect(refreshMembers).not.toHaveBeenCalled();
    unsub();
  });

  it('(l) an onTreeMissing failure does not fail the refresh cycle', async () => {
    const getLocalTree = vi.fn().mockResolvedValue({ savedAt: 200 });
    const getServerTree = vi.fn().mockResolvedValue(null);
    const refreshMembers = vi.fn();
    const onStatus = vi.fn();
    const onServerReachable = vi.fn().mockResolvedValue(undefined);
    const onTreeMissing = vi.fn().mockRejectedValue(new Error('idb broken'));

    const unsub = subscribeReconnectRefresh({
      getLocalTree,
      getServerTree,
      refreshMembers,
      onStatus,
      onServerReachable,
      onTreeMissing,
    });

    window.dispatchEvent(new Event('online'));
    await new Promise((r) => setTimeout(r, 0));

    expect(onStatus).toHaveBeenCalledWith('kept', 'active');
    expect(onServerReachable).toHaveBeenCalledTimes(1);
    unsub();
  });
});
