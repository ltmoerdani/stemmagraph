// Public share rate limiter tests (ADR 0010). The clock is injected so the
// window behavior is deterministic: allowed until the limit, then rejected with
// the correct retryAfter, recovering exactly when the window passes, with the count
// kept separate per key.

import { describe, expect, it } from 'vitest'
import { FixedWindowRateLimiter } from './rate-limit'

function makeClock() {
  let nowMs = 1_000_000;
  return {
    now: () => nowMs,
    advance: (ms: number) => {
      nowMs += ms;
    },
  };
}

describe('FixedWindowRateLimiter', () => {
  it('allows exactly up to the limit, then rejects', () => {
    const clock = makeClock();
    const limiter = new FixedWindowRateLimiter({ limit: 3, windowMs: 60_000 }, clock.now);
    expect(limiter.check('ip-a').allowed).toBe(true);
    expect(limiter.check('ip-a').allowed).toBe(true);
    const third = limiter.check('ip-a');
    expect(third.allowed).toBe(true);
    expect(third.remaining).toBe(0);
    const fourth = limiter.check('ip-a');
    expect(fourth.allowed).toBe(false);
    expect(fourth.remaining).toBe(0);
  });

  it('retryAfterSeconds is computed from the oldest hit still locking the window', () => {
    const clock = makeClock();
    const limiter = new FixedWindowRateLimiter({ limit: 1, windowMs: 30_000 }, clock.now);
    limiter.check('ip-a');
    clock.advance(10_000);
    const blocked = limiter.check('ip-a');
    expect(blocked.allowed).toBe(false);
    // The first hit at ms 1,000,000 locks until 1,030,000; now
    // 1,010,000, the remaining 20 seconds rounded up.
    expect(blocked.retryAfterSeconds).toBe(20);
  });

  it('the window recovers exactly after the duration passes', () => {
    const clock = makeClock();
    const limiter = new FixedWindowRateLimiter({ limit: 2, windowMs: 60_000 }, clock.now);
    limiter.check('ip-a');
    limiter.check('ip-a');
    expect(limiter.check('ip-a').allowed).toBe(false);
    clock.advance(60_000);
    const recovered = limiter.check('ip-a');
    expect(recovered.allowed).toBe(true);
    expect(recovered.remaining).toBe(1);
  });

  it('different keys do not affect each other', () => {
    const clock = makeClock();
    const limiter = new FixedWindowRateLimiter({ limit: 1, windowMs: 60_000 }, clock.now);
    expect(limiter.check('ip-a').allowed).toBe(true);
    expect(limiter.check('ip-b').allowed).toBe(true);
    expect(limiter.check('ip-a').allowed).toBe(false);
    expect(limiter.check('ip-b').allowed).toBe(false);
  });

  it('invalid configuration is rejected in the constructor', () => {
    expect(() => new FixedWindowRateLimiter({ limit: 0, windowMs: 1000 })).toThrow();
    expect(() => new FixedWindowRateLimiter({ limit: 5, windowMs: 0 })).toThrow();
    expect(() => new FixedWindowRateLimiter({ limit: 1.5, windowMs: 1000 })).toThrow();
  });

  it('reset clears the entire count', () => {
    const clock = makeClock();
    const limiter = new FixedWindowRateLimiter({ limit: 1, windowMs: 60_000 }, clock.now);
    limiter.check('ip-a');
    limiter.reset();
    expect(limiter.check('ip-a').allowed).toBe(true);
  });
});
