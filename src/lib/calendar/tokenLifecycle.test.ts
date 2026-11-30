/**
 * Dedicated v400 AC5 tests: pure ICS token lifecycle module
 * (src/lib/calendar/tokenLifecycle.ts).
 *
 * Coverage: token age (rotatedAt falling back to createdAt), the 90-day
 * rotation guard (exactly 90 days is not rotated), the 7-day grace guard for the
 * prev token (exactly 7 days is still valid), and fail-closed handling of broken values.
 */
import { describe, expect, it } from 'vitest';
import {
  ICS_TOKEN_GRACE_DAYS,
  ICS_TOKEN_MAX_AGE_DAYS,
  isPrevTokenWithinGrace, isTokenDueForRotation, tokenAgeStart,
} from './tokenLifecycle';

const DAY_MS = 86_400_000;
const CREATED = new Date('2026-07-01T00:00:00.000Z');

describe('tokenAgeStart (v400)', () => {
  it('a valid rotatedAt is used as-is', () => {
    const rotated = new Date(CREATED.getTime() + 30 * DAY_MS);
    expect(tokenAgeStart({ rotatedAt: rotated, createdAt: CREATED }).getTime()).toBe(rotated.getTime());
  });

  it('a null rotatedAt falls back to createdAt (v400 contract fallback)', () => {
    expect(tokenAgeStart({ rotatedAt: null, createdAt: CREATED }).getTime()).toBe(CREATED.getTime());
  });

  it('a broken rotatedAt falls back to createdAt (fail safe to the value that certainly exists)', () => {
    expect(tokenAgeStart({ rotatedAt: 'bukan-tanggal', createdAt: CREATED }).getTime()).toBe(CREATED.getTime());
  });

  it('a broken createdAt throws a TypeError (fail closed)', () => {
    expect(() => tokenAgeStart({ rotatedAt: null, createdAt: 'bukan-tanggal' })).toThrow(TypeError);
  });

  it('accepts an ISO string as input', () => {
    expect(tokenAgeStart({ rotatedAt: null, createdAt: CREATED.toISOString() }).getTime()).toBe(CREATED.getTime());
  });
});

describe('isTokenDueForRotation (v400, age > 90 days)', () => {
  it('constant: 90 days maximum age', () => {
    expect(ICS_TOKEN_MAX_AGE_DAYS).toBe(90);
  });

  it('91 days of age: due', () => {
    const now = new Date(CREATED.getTime() + 91 * DAY_MS);
    expect(isTokenDueForRotation({ rotatedAt: null, createdAt: CREATED }, now)).toBe(true);
  });

  it('exactly 90 days: not yet due (age > max, not age >= max)', () => {
    const now = new Date(CREATED.getTime() + 90 * DAY_MS);
    expect(isTokenDueForRotation({ rotatedAt: null, createdAt: CREATED }, now)).toBe(false);
  });

  it('89 days of age: not yet due', () => {
    const now = new Date(CREATED.getTime() + 89 * DAY_MS);
    expect(isTokenDueForRotation({ rotatedAt: null, createdAt: CREATED }, now)).toBe(false);
  });

  it('age is computed from the last rotatedAt, not createdAt, when it has been rotated before', () => {
    const rotated = new Date(CREATED.getTime() + 80 * DAY_MS);
    const now = rotated.getTime() + 91 * DAY_MS;
    expect(isTokenDueForRotation({ rotatedAt: rotated, createdAt: CREATED }, new Date(now))).toBe(true);
    expect(isTokenDueForRotation({ rotatedAt: rotated, createdAt: CREATED }, new Date(rotated.getTime() + 90 * DAY_MS))).toBe(false);
  });

  it('a broken now throws a TypeError (fail closed)', () => {
    expect(() => isTokenDueForRotation({ rotatedAt: null, createdAt: CREATED }, 'rusak')).toThrow(TypeError);
  });
});

describe('isPrevTokenWithinGrace (v400, 7-day grace)', () => {
  it('constant: 7-day grace', () => {
    expect(ICS_TOKEN_GRACE_DAYS).toBe(7);
  });

  it('2 days since rotation: still within grace', () => {
    const rotatedAt = new Date('2026-10-20T00:00:00.000Z');
    expect(isPrevTokenWithinGrace(rotatedAt, new Date(rotatedAt.getTime() + 2 * DAY_MS))).toBe(true);
  });

  it('exactly 7 days: still valid (<= grace)', () => {
    const rotatedAt = new Date('2026-10-19T00:00:00.000Z');
    expect(isPrevTokenWithinGrace(rotatedAt, new Date(rotatedAt.getTime() + 7 * DAY_MS))).toBe(true);
  });

  it('past 7 days (7 days + 1 ms): invalid, 404', () => {
    const rotatedAt = new Date('2026-10-19T00:00:00.000Z');
    expect(isPrevTokenWithinGrace(rotatedAt, new Date(rotatedAt.getTime() + 7 * DAY_MS + 1))).toBe(false);
  });

  it('rotatedAt null: fails closed (never valid)', () => {
    expect(isPrevTokenWithinGrace(null, new Date())).toBe(false);
  });

  it('rotatedAt broken: fails closed', () => {
    expect(isPrevTokenWithinGrace('bukan-tanggal', new Date())).toBe(false);
  });

  it('now broken: fails closed', () => {
    expect(isPrevTokenWithinGrace(new Date(), 'rusak')).toBe(false);
  });
});
