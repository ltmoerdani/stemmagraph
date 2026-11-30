// Unit test for the pure place backfill planner (S1F2-C): name normalization,
// dedupe across spellings per tree, displayName verbatim after whitespace tidying,
// skip already-linked and empty-place, null safety, call idempotency
// twice, plus plan separation between trees. No DB at all.

import { describe, expect, it } from 'vitest'
import { buildPlaceBackfillPlan, normalizePlaceName } from './placeBackfillPlan'
import type { PlaceBackfillEventInput } from './placeBackfillPlan'

function event(overrides: Partial<PlaceBackfillEventInput> = {}): PlaceBackfillEventInput {
  return {
    eventId: 'e1',
    treeId: 't1',
    memberId: 'm1',
    eventType: 'BIRTH',
    existingPlaceId: null,
    placeText: 'Bandung, Jawa Barat',
    ...overrides,
  }
}

describe('normalizePlaceName', () => {
  it('trims, collapses consecutive whitespace into a single space, then lowercases', () => {
    expect(normalizePlaceName('  Bukittinggi\t\n Sumatera   Barat  ')).toBe('bukittinggi sumatera barat')
  })

  it('null, undefined, and empty text yield an empty string without throwing', () => {
    expect(normalizePlaceName(null)).toBe('')
    expect(normalizePlaceName(undefined)).toBe('')
    expect(normalizePlaceName('   ')).toBe('')
  })
})

describe('buildPlaceBackfillPlan - aksi', () => {
  it('plain event: one place is created with displayName whitespace tidied, original capitalization kept', () => {
    const plan = buildPlaceBackfillPlan([event({ placeText: '  Bandung,   Jawa Barat ' })])
    expect(plan.createPlaces).toHaveLength(1)
    expect(plan.createPlaces[0]?.displayName).toBe('Bandung, Jawa Barat')
    expect(plan.createPlaces[0]?.normalizedName).toBe('bandung, jawa barat')
    expect(plan.createPlaces[0]?.treeId).toBe('t1')
    expect(plan.linkEvents).toHaveLength(1)
    expect(plan.linkEvents[0]?.needsCreate).toBe(true)
    expect(plan.linkEvents[0]?.eventId).toBe('e1')
  })

  it('dedupe across spellings differing in capitalization and spacing within one tree: one create, two links', () => {
    const plan = buildPlaceBackfillPlan([
      event({ eventId: 'e1', placeText: 'Solo  Jawa Tengah' }),
      event({ eventId: 'e2', memberId: 'm2', placeText: 'solo jawa tengah' }),
    ])
    expect(plan.createPlaces).toHaveLength(1)
    // The first spelling that contributes a displayName.
    expect(plan.createPlaces[0]?.displayName).toBe('Solo Jawa Tengah')
    expect(plan.linkEvents).toHaveLength(2)
    expect(plan.linkEvents.map((l) => l.eventId)).toEqual(['e1', 'e2'])
    expect(plan.linkEvents.every((l) => l.normalizedName === 'solo jawa tengah')).toBe(true)
  })

  it('a name already in existingPlaces is not created again: needsCreate false', () => {
    const plan = buildPlaceBackfillPlan(
      [event({ placeText: 'Bandung, Jawa Barat' })],
      [{ treeId: 't1', normalizedName: 'bandung, jawa barat', displayName: 'Bandung, Jawa Barat' }],
    )
    expect(plan.createPlaces).toHaveLength(0)
    expect(plan.linkEvents).toHaveLength(1)
    expect(plan.linkEvents[0]?.needsCreate).toBe(false)
    // The canonical spelling of the existing place is used for the report.
    expect(plan.linkEvents[0]?.displayName).toBe('Bandung, Jawa Barat')
  })
})

describe('buildPlaceBackfillPlan - skip', () => {
  it('an event that already has a placeId is skipped with reason already-linked', () => {
    const plan = buildPlaceBackfillPlan([
      event({ eventId: 'e1', existingPlaceId: 'place-1' }),
      event({ eventId: 'e2', placeText: 'Solo' }),
    ])
    expect(plan.createPlaces).toHaveLength(1)
    expect(plan.linkEvents.map((l) => l.eventId)).toEqual(['e2'])
    expect(plan.skips).toHaveLength(1)
    expect(plan.skips[0]).toMatchObject({ eventId: 'e1', reason: 'already-linked' })
  })

  it('an empty or whitespace place is skipped with reason empty-place', () => {
    const plan = buildPlaceBackfillPlan([
      event({ eventId: 'e1', placeText: '' }),
      event({ eventId: 'e2', placeText: '   ' }),
    ])
    expect(plan.createPlaces).toHaveLength(0)
    expect(plan.linkEvents).toHaveLength(0)
    expect(plan.skips.map((s) => s.reason)).toEqual(['empty-place', 'empty-place'])
  })

  it('null safety: null/undefined placeText and existingPlaceId do not throw', () => {
    const plan = buildPlaceBackfillPlan([
      event({ eventId: 'e1', placeText: null, existingPlaceId: null }),
      event({ eventId: 'e2', placeText: undefined, existingPlaceId: undefined }),
    ])
    expect(plan.createPlaces).toHaveLength(0)
    expect(plan.linkEvents).toHaveLength(0)
    expect(plan.skips.map((s) => s.reason)).toEqual(['empty-place', 'empty-place'])
  })
})

describe('buildPlaceBackfillPlan - idempotency and multi-tree', () => {
  it('called twice with the same input: identical plan result (pure)', () => {
    const input = [event(), event({ eventId: 'e2', memberId: 'm2', placeText: 'solo jawa tengah' })]
    const first = buildPlaceBackfillPlan(input)
    const second = buildPlaceBackfillPlan(input)
    expect(second).toEqual(first)
  })

  it('second pass after links are filled and places recorded: zero create, zero link, all skip', () => {
    const input = [event({ placeText: 'Bandung, Jawa Barat' })]
    const first = buildPlaceBackfillPlan(input)

    // Simulate the first run completing: the place is created and every event linked.
    const created = first.createPlaces.map((p) => ({
      treeId: p.treeId,
      normalizedName: p.normalizedName,
      displayName: p.displayName,
    }))
    const linked = input.map((e) => ({
      ...e,
      existingPlaceId: `place-${e.eventId}`,
    }))

    const second = buildPlaceBackfillPlan(linked, created)
    expect(second.createPlaces).toHaveLength(0)
    expect(second.linkEvents).toHaveLength(0)
    expect(second.skips).toHaveLength(1)
    expect(second.skips[0]?.reason).toBe('already-linked')
  })

  it('multiple trees kept separate: the same name in two trees yields two createPlaces', () => {
    const plan = buildPlaceBackfillPlan([
      event({ eventId: 'e1', treeId: 't1', placeText: 'Yogyakarta' }),
      event({ eventId: 'e2', treeId: 't2', placeText: 'yogyakarta' }),
    ])
    expect(plan.createPlaces).toHaveLength(2)
    expect(plan.createPlaces.map((p) => p.treeId)).toEqual(['t1', 't2'])
    expect(plan.linkEvents.every((l) => l.needsCreate)).toBe(true)
    expect(plan.skips).toHaveLength(0)
  })
})
