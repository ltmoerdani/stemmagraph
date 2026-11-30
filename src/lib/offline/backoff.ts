// Pure backoff module for outbox flush retries (GOAL v113).
// The formula follows the AWS full jitter pattern: delay = floor(rng() * min(CAP_MS, BASE_MS * 2^attempt)).
// Side-effect free functions; rng can be injected to keep tests deterministic.

export const BASE_MS = 500;
export const CAP_MS = 20000;
export const MAX_ATTEMPTS = 5;

export function computeBackoff(attempt: number, rng: () => number = Math.random): number {
  return Math.floor(rng() * Math.min(CAP_MS, BASE_MS * 2 ** attempt));
}
