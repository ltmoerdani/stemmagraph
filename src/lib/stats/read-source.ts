/**
 * Stats by-century read-source switch (v384, GAP 0.6 cutover phase of ADR
 * 0011): the STATS_READ_SOURCE env var selects the aggregation path of the
 * four by-century routes on the server. The default is entity (the v383 path,
 * compute*FromEvents); the value legacy runs the existing legacy compute over
 * records mapped from LifeEvent rows, giving an instant rollback fallback
 * path without a redeploy (a restart with a different env var is enough). An
 * unknown value always falls back to the default so an env typo can never
 * take a route down. Pure: no I/O, no system clock.
 */

export type StatsReadSource = 'entity' | 'legacy'

/** Name of the env var read by the server per request (not at module load). */
export const STATS_READ_SOURCE_ENV = 'STATS_READ_SOURCE'

/** The default and the only path considered valid besides legacy. */
export const DEFAULT_STATS_READ_SOURCE: StatsReadSource = 'entity'

/**
 * Resolve the env value into a read path. Only the exact string 'legacy'
 * selects legacy; undefined, an empty value, and any other value yield the
 * default entity.
 */
export function resolveReadSource(raw: string | undefined): StatsReadSource {
  if (raw === 'legacy') return 'legacy'
  return DEFAULT_STATS_READ_SOURCE
}
