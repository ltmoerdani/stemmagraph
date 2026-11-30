import type { FamilyMember } from '../../../types/family';

/**
 * Incremental hydration (S-09 AC4).
 *
 * Node/edge construction is memoized per generation scope: cache entries
 * survive as long as the source objects (member in familyStore) keep the same
 * reference identity, so expanding one branch only creates the generation
 * nodes of that branch. Old nodes are reused with identical object
 * references; React Flow does not remount unchanged parts. No new storage:
 * this cache is purely a render cache.
 */
export interface StableHydrationEntry<S, V> {
  /** The source object the value is based on; compared by reference. */
  sources: readonly S[];
  value: V;
}

export interface HydrationSpec<S, V> {
  key: string;
  sources: readonly S[];
  build: () => V;
}

export interface HydrationOutput<S, V> {
  values: V[];
  cache: Map<string, StableHydrationEntry<S, V>>;
}

/**
 * Stable hydration per key (node id / edge id). When sources are identical
 * to the cache, the old value is reused (stable reference).
 */
export const hydrateStableByKey = <S, V>(
  previous: ReadonlyMap<string, StableHydrationEntry<S, V>>,
  desired: ReadonlyArray<HydrationSpec<S, V>>
): HydrationOutput<S, V> => {
  const cache = new Map<string, StableHydrationEntry<S, V>>();
  const values: V[] = [];
  for (const spec of desired) {
    const prev = previous.get(spec.key);
    const reusable =
      prev !== undefined &&
      prev.sources.length === spec.sources.length &&
      prev.sources.every((source, index) => source === spec.sources[index]);
    if (reusable && prev) {
      cache.set(spec.key, prev);
      values.push(prev.value);
    } else {
      const value = spec.build();
      cache.set(spec.key, { sources: spec.sources, value });
      values.push(value);
    }
  }
  return { values, cache };
};

/** Group members per generation (ordered keys) for per-scope memoization. */
export const groupMembersByGeneration = (
  members: ReadonlyArray<FamilyMember>
): Map<number, FamilyMember[]> => {
  const byGeneration = new Map<number, FamilyMember[]>();
  for (const member of members) {
    const generation = member.generation ?? 0;
    const bucket = byGeneration.get(generation);
    if (bucket) {
      bucket.push(member);
    } else {
      byGeneration.set(generation, [member]);
    }
  }
  return new Map(
    Array.from(byGeneration.entries()).sort((a, b) => a[0] - b[0])
  );
};
