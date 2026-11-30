// v399: pure aggregation module for the place distribution map (Local Phase 1).
// Input is a list of place coordinates, output pure {lat,lng,count} points:
// no place names, no member identities. Projection and rendering
// happen in UI components; this module only computes.
// 2-decimal rounding makes each aggregation cell about 1.1 km at the equator.

export interface PlaceCoordinateInput {
  latitude: number | null;
  longitude: number | null;
}

export interface PlaceDistributionPoint {
  lat: number;
  lng: number;
  count: number;
}

export interface PlaceDistributionResult {
  points: PlaceDistributionPoint[];
  /** Number of places with valid coordinates included in the aggregation. */
  totalPlaced: number;
  /** Number of places without coordinates or with out-of-range coordinates. */
  excludedNoCoords: number;
}

const ERROR_PREFIX = 'place-distribution';

/** Round to 2 decimals; +0 normalizes -0 so cell keys stay stable. */
function round2(value: number): number {
  return Math.round(value * 100) / 100 + 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Valid coordinates: finite and within the official degree ranges. */
function isValidLat(value: number): boolean {
  return Number.isFinite(value) && value >= -90 && value <= 90;
}

function isValidLng(value: number): boolean {
  return Number.isFinite(value) && value >= -180 && value <= 180;
}

export function computePlaceDistribution(entries: unknown): PlaceDistributionResult {
  if (!Array.isArray(entries)) {
    throw new Error(`${ERROR_PREFIX}: input must be an array`);
  }

  const cells = new Map<string, PlaceDistributionPoint>();
  let totalPlaced = 0;
  let excludedNoCoords = 0;

  for (let index = 0; index < entries.length; index += 1) {
    const entry: unknown = entries[index];
    if (!isRecord(entry)) {
      throw new Error(`${ERROR_PREFIX}: entry at index ${index} must be an object`);
    }

    const rawLat: unknown = entry.latitude;
    const rawLng: unknown = entry.longitude;
    if (rawLat !== null && typeof rawLat !== 'number') {
      throw new Error(`${ERROR_PREFIX}: entry at index ${index} latitude must be a number or null`);
    }
    if (rawLng !== null && typeof rawLng !== 'number') {
      throw new Error(`${ERROR_PREFIX}: entry at index ${index} longitude must be a number or null`);
    }

    const lat = rawLat as number | null;
    const lng = rawLng as number | null;

    if (
      lat === null ||
      lng === null ||
      !isValidLat(lat) ||
      !isValidLng(lng)
    ) {
      excludedNoCoords += 1;
      continue;
    }

    const rLat = round2(lat);
    const rLng = round2(lng);
    const key = `${rLat},${rLng}`;
    const existing = cells.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      cells.set(key, { lat: rLat, lng: rLng, count: 1 });
    }
    totalPlaced += 1;
  }

  // Deterministic order: count descending, then lat ascending, then lng ascending.
  const points = [...cells.values()].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (a.lat !== b.lat) return a.lat - b.lat;
    return a.lng - b.lng;
  });

  return { points, totalPlaced, excludedNoCoords };
}
