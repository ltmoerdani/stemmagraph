/**
 * Shadow-read parity harness (v384, GAP 0.6 cutover phase of ADR 0011): runs
 * the legacy compute against the entity compute (compute*FromEvents) over the
 * same tree data and then assembles a deterministic fingerprint-carrying diff
 * report. It becomes the running parity evidence tool: a stable sha256
 * fingerprint is used as the per-tree trace marker per the cutover contract
 * in ADR 0011.
 *
 * Contract:
 *   - Input per module: legacy records (exactly the shape of the existing
 *   stats modules) and concise LifeEvent rows EntityEventInput.
 *   - The comparison uses compare*CenturyParity from the v380 parity module
 *   as is; this module does NOT change the signature of any module.
 *   - The per-module fingerprint covers the input data AND the comparison
 *   result (match, diffs): two checks with different data or results never
 *   share a fingerprint; re-checking identical data yields an identical
 *   fingerprint.
 *   - Output: per module (match, diffs, fingerprint) plus an allMatch summary
 *   and a combined fingerprint. Deterministic: no randomness, no system
 *   clock, no I/O (sha256 is a pure function).
 */

import { createHash } from 'node:crypto'
import {
  compareBirthsCenturyParity,
  compareDeathsCenturyParity,
  compareWeddingsCenturyParity,
  compareDivorcesCenturyParity,
  type CenturyParityResult,
  type EntityEventInput,
} from './event-entity-parity'
import type { BirthRecord } from './births-by-century'
import type { DeathRecord } from './deaths-by-century'
import type { WeddingRecord } from './weddings-by-century'
import type { DivorceRecord } from './divorces-by-century'

/** Report for one century module. */
export interface ShadowReadModuleReport {
  module: string
  match: boolean
  diffs: string[]
  fingerprint: string
}

/** Full shadow-read report over the four century modules. */
export interface ShadowReadReport {
  allMatch: boolean
  modules: ShadowReadModuleReport[]
  fingerprint: string
}

/** Shadow-read input: the legacy vs entity pair per module. */
export interface ShadowReadInput {
  birthsLegacy: readonly BirthRecord[]
  birthsEntity: readonly EntityEventInput[]
  deathsLegacy: readonly DeathRecord[]
  deathsEntity: readonly EntityEventInput[]
  weddingsLegacy: readonly WeddingRecord[]
  weddingsEntity: readonly EntityEventInput[]
  divorcesLegacy: readonly DivorceRecord[]
  divorcesEntity: readonly EntityEventInput[]
}

function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, val) => val)
}

function fingerprintOf(name: string, legacy: unknown, entity: unknown, result: CenturyParityResult): string {
  const material = stableStringify({
    module: name,
    legacy,
    entity,
    match: result.match,
    diffs: result.diffs,
  })
  return createHash('sha256').update(material).digest('hex')
}

function moduleReport(name: string, legacy: unknown, entity: unknown, result: CenturyParityResult): ShadowReadModuleReport {
  return { module: name, match: result.match, diffs: result.diffs, fingerprint: fingerprintOf(name, legacy, entity, result) }
}

/**
 * Run the comparison for the four century modules. Module order is canonical:
 * births, deaths, weddings, divorces; the combined fingerprint is computed
 * over the sequence of per-module fingerprints so it is stable across calls
 * with the same input and always changes when the input or the result
 * changes.
 */
export function runShadowReadParity(input: ShadowReadInput): ShadowReadReport {
  const modules = [
    moduleReport('births-by-century', input.birthsLegacy, input.birthsEntity, compareBirthsCenturyParity(input.birthsLegacy, input.birthsEntity)),
    moduleReport('deaths-by-century', input.deathsLegacy, input.deathsEntity, compareDeathsCenturyParity(input.deathsLegacy, input.deathsEntity)),
    moduleReport('weddings-by-century', input.weddingsLegacy, input.weddingsEntity, compareWeddingsCenturyParity(input.weddingsLegacy, input.weddingsEntity)),
    moduleReport('divorces-by-century', input.divorcesLegacy, input.divorcesEntity, compareDivorcesCenturyParity(input.divorcesLegacy, input.divorcesEntity)),
  ]
  const allMatch = modules.every((m) => m.match)
  const fingerprint = createHash('sha256').update(modules.map((m) => m.fingerprint).join('')).digest('hex')
  return { allMatch, modules, fingerprint }
}
