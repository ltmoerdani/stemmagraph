// Place backfill planner, pure with no DB (ADR 0011 decision 3 phase 2,
// item S1F2-C, sibling of S1F2-B for dates). The script scripts/backfill-places.ts
// reads the LifeEvents of members of one treeId together with legacy place text from
// FamilyMember.birthPlace, then hands the decision to this module: which
// places must be created, which events are linked, and which events
// are skipped along with the reason. This module does NOT touch the database,
// files, or the environment, so it is safe to re-run and easy to test.
//
// Plan rules per event:
//   1. The event already has a filled placeId -> skip 'already-linked'
//      (this is the key to idempotency across runs).
//   2. Place text empty/null/whitespace -> skip 'empty-place'
//      (never invent a place name).
//   3. Otherwise -> link to a place keyed by normalizedName per treeId.
//      When the key does not exist yet (neither in the existing place list nor in
//      this plan itself), a new place is scheduled through createPlaces.
//
// displayName is the source spelling after whitespace is tidied (trim and
// collapse runs into a single space) so the original capitalization still shows;
// normalizedName is the lowercase version of displayName and is used as the
// dedupe key per treeId, following @unique([treeId, normalizedName]) on the
// Place model. currentLocation is NOT in the scope of this item.

/** Tidies whitespace: trim then collapse runs into a single space, capitalization left alone. */
export function collapsePlaceWhitespace(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ')
}

/**
 * Normalizes a place name for the comparison key: trim, collapse whitespace
 * runs into a single space, then lowercase. The original text is kept
 * by the caller for display (see collapsePlaceWhitespace and the plan result).
 * Null, undefined, or empty text yields an empty string without throwing.
 */
export function normalizePlaceName(raw: string | null | undefined): string {
  return collapsePlaceWhitespace(raw ?? '').toLowerCase()
}

/** Minimum event data the planner needs. */
export interface PlaceBackfillEventInput {
  eventId: string
  treeId: string
  memberId: string
  eventType: string
  /** placeId already filled on the LifeEvent; null/undefined when not yet. */
  existingPlaceId?: string | null
  /** Source place text for this event (e.g. the member birthPlace); null when absent. */
  placeText?: string | null
}

/** Place already in the DB for one tree; its dedupe key pair. */
export interface ExistingPlaceInput {
  treeId: string
  normalizedName: string
  /** Optional, for reporting only: the display spelling of the existing place. */
  displayName?: string
}

/** New place that must be created; unique per (treeId, normalizedName) pair. */
export interface PlaceToCreate {
  treeId: string
  /** Source spelling after whitespace is tidied; original capitalization preserved. */
  displayName: string
  /** Lowercase version of displayName; the unique key per treeId. */
  normalizedName: string
}

/** One placeId write to a LifeEvent. */
export interface PlaceLinkAction {
  eventId: string
  treeId: string
  memberId: string
  eventType: string
  /** Canonical spelling of the target place, for reporting and place creation. */
  displayName: string
  normalizedName: string
  /** true when the place must be created first (see createPlaces), false when it already exists in the DB. */
  needsCreate: boolean
}

/** One event that was not written, along with its reason. */
export interface PlaceBackfillSkip {
  eventId: string
  treeId: string
  memberId: string
  eventType: string
  reason: 'already-linked' | 'empty-place'
}

/** Planning result; createPlaces and linkEvents are written by the script, skips are for reporting only. */
export interface PlaceBackfillPlan {
  createPlaces: PlaceToCreate[]
  linkEvents: PlaceLinkAction[]
  skips: PlaceBackfillSkip[]
}

interface KnownPlace {
  kind: 'existing' | 'planned'
  displayName: string
}

function placeKey(treeId: string, normalizedName: string): string {
  return `${treeId}::${normalizedName}`
}

/**
 * Builds the place backfill plan from a list of events. Pure: no DB, no
 * I/O, deterministic for the same input so calling it twice
 * yields an identical result. Dedupe uses normalizedName per treeId: two spellings
 * with different capitalization or spacing point at the same place.
 */
export function buildPlaceBackfillPlan(
  events: readonly PlaceBackfillEventInput[],
  existingPlaces: readonly ExistingPlaceInput[] = [],
): PlaceBackfillPlan {
  const createPlaces: PlaceToCreate[] = []
  const linkEvents: PlaceLinkAction[] = []
  const skips: PlaceBackfillSkip[] = []

  const known = new Map<string, KnownPlace>()
  for (const place of existingPlaces) {
    const key = placeKey(place.treeId, normalizePlaceName(place.normalizedName))
    if (!known.has(key)) {
      known.set(key, { kind: 'existing', displayName: place.displayName ?? '' })
    }
  }

  for (const event of events) {
    if (typeof event.existingPlaceId === 'string' && event.existingPlaceId.trim().length > 0) {
      skips.push({
        eventId: event.eventId,
        treeId: event.treeId,
        memberId: event.memberId,
        eventType: event.eventType,
        reason: 'already-linked',
      })
      continue
    }

    const displayName = collapsePlaceWhitespace(event.placeText ?? '')
    if (displayName.length === 0) {
      skips.push({
        eventId: event.eventId,
        treeId: event.treeId,
        memberId: event.memberId,
        eventType: event.eventType,
        reason: 'empty-place',
      })
      continue
    }

    const normalizedName = normalizePlaceName(displayName)
    const key = placeKey(event.treeId, normalizedName)
    const seen = known.get(key)
    if (seen === undefined) {
      const planned: KnownPlace = { kind: 'planned', displayName }
      known.set(key, planned)
      createPlaces.push({ treeId: event.treeId, displayName, normalizedName })
    }
    linkEvents.push({
      eventId: event.eventId,
      treeId: event.treeId,
      memberId: event.memberId,
      eventType: event.eventType,
      displayName: seen !== undefined && seen.displayName.length > 0 ? seen.displayName : displayName,
      normalizedName,
      needsCreate: seen === undefined || seen.kind !== 'existing',
    })
  }

  return { createPlaces, linkEvents, skips }
}
