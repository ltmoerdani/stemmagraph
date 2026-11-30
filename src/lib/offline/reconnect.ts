// v111 slice 1a: refresh tree data when the internet connection comes back.
//
// The pattern follows autoSave.ts: one subscribe function that attaches an
// 'online' event listener on window and returns an unsubscribe function
// to clean it up. All data sources are injected through
// deps so the decision logic (refreshed, kept, offline_still) can be
// tested separately from IndexedDB and a real server.
//
// Per-tree flow on an 'online' event:
// 1. getLocalTree null or failing: skip this tree, continue with the next.
// 2. getServerTree rejects: the server is still unreachable, status
//    'offline_still', continue to the next tree without throwing.
// 3. server savedAt is newer than local: refreshMembers runs
//    inside try-catch; success means 'refreshed', failure means
//    'kept' because the local data stays in use.
// 4. Otherwise: 'kept', the local data is not overwritten.
//
// Additional guards (slice 1b): the inFlight flag ignores duplicate triggers
// while a refresh is still running, the disposed flag ensures in-flight
// results are not written after unsubscribe, and the
// navigator.onLine fallback is checked once at subscribe time (an initial trigger when
// already online).

export type ReconnectStatus = 'refreshed' | 'kept' | 'offline_still';

export interface ReconnectTreeMeta {
  savedAt: number;
}

export interface ReconnectRefreshDeps {
  getLocalTree: (name: string) => Promise<ReconnectTreeMeta | null>;
  getServerTree: (name: string) => Promise<ReconnectTreeMeta | null>;
  refreshMembers: (name: string) => Promise<void>;
  onStatus?: (status: ReconnectStatus, treeName: string) => void;
  listTreeNames?: () => Promise<string[]>;
  /** v112 slice 3: called once per refreshAll cycle when at least one tree is confirmed reachable. */
  onServerReachable?: () => Promise<void>;
  /**
   * Called when the server answers that the tree does not exist (getServerTree
   * null while the local one exists). The caller may discard the now-orphaned offline
   * snapshot; this module deletes nothing itself because it has
   * no access to IndexedDB or the outbox.
   */
  onTreeMissing?: (treeName: string) => Promise<void>;
}

export function subscribeReconnectRefresh(deps: ReconnectRefreshDeps): () => void {
  const { getLocalTree, getServerTree, refreshMembers, onStatus, listTreeNames, onServerReachable, onTreeMissing } = deps;

  let disposed = false;
  let inFlight = false;

  const refreshAll = async (): Promise<void> => {
    if (disposed || inFlight) {
      return;
    }
    inFlight = true;
    try {
      const names = listTreeNames ? await listTreeNames() : ['active'];

      // v112 slice 3: true when at least one tree is confirmed server
      // reachable in this cycle (refreshed or kept path, not
      // offline_still). Called once at the end of the cycle, not per tree.
      let serverReachable = false;

      for (const name of names) {
        if (disposed) {
          return;
        }

        let local: ReconnectTreeMeta | null;
        try {
          local = await getLocalTree(name);
        } catch {
          continue;
        }
        if (disposed) {
          return;
        }
        if (local === null) {
          continue;
        }

        let server: ReconnectTreeMeta | null;
        try {
          server = await getServerTree(name);
        } catch {
          if (disposed) {
            return;
          }
          onStatus?.('offline_still', name);
          continue;
        }
        if (disposed) {
          return;
        }

        // The server has no record for this tree: treat it as not newer,
        // keep the local data, and give the caller a chance to
        // discard the orphaned snapshot (the tree was deleted on the server).
        if (server === null) {
          serverReachable = true;
          if (onTreeMissing) {
            try {
              await onTreeMissing(name);
            } catch {
              // Cleanup is best effort: a failure must not
              // stop the refresh cycle for other trees.
            }
            if (disposed) {
              return;
            }
          }
          onStatus?.('kept', name);
          continue;
        }

        if (server.savedAt > local.savedAt) {
          try {
            await refreshMembers(name);
            if (disposed) {
              return;
            }
            serverReachable = true;
            onStatus?.('refreshed', name);
          } catch {
            if (disposed) {
              return;
            }
            // The server answered, only the member refresh failed.
            serverReachable = true;
            onStatus?.('kept', name);
          }
        } else {
          serverReachable = true;
          onStatus?.('kept', name);
        }
      }

      // v112 slice 3: once per cycle, only when at least one tree is
      // confirmed reachable (refreshed or kept). Disposed is checked
      // before calling so in-flight results are not processed after unsub.
      if (onServerReachable && serverReachable && !disposed) {
        await onServerReachable();
      }
    } finally {
      inFlight = false;
    }
  };

  const handleOnline = (): void => {
    void refreshAll();
  };

  window.addEventListener('online', handleOnline);

  // One-time fallback at subscribe time: when already online, run the
  // initial refresh without waiting for the next event.
  if (navigator.onLine) {
    void refreshAll();
  }

  return () => {
    disposed = true;
    window.removeEventListener('online', handleOnline);
  };
}
