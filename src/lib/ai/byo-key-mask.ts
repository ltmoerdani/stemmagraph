/**
 * API key masking for logs (STG v420 Pillar 5, micro-2, AC1).
 *
 * Contract: a user API key NEVER appears in full in logs, error
 * messages, or exceptions. Every logging path in the BYO module must
 * go through maskApiKey before writing anything out.
 */

/**
 * Minimum length for the last 4 characters to be shown. Below this
 * threshold the suffix could give away most of the key, so every
 * character is hidden without exception.
 */
const MIN_MASKED_LENGTH = 12;

/**
 * Hide an API key for logging purposes.
 *
 * Long keys appear as `****` followed by the last 4 characters
 * (e.g. `****9f2a`), short keys are fully hidden as `****`. The output
 * is guaranteed to contain neither the key prefix nor its middle part.
 *
 * @param key Raw API key, may be an empty string or non-string.
 * @returns A safe representation for logs.
 */
export function maskApiKey(key: unknown): string {
  if (typeof key !== 'string' || key.length < MIN_MASKED_LENGTH) {
    return '****';
  }
  return `****${key.slice(-4)}`;
}

/**
 * Build a generic error message for API key related failures.
 *
 * The produced message contains neither the key nor a masked suffix
 * for paths treated as sensitive (validation, decryption), so an error
 * that spreads to the console or a crash report stays leak-free.
 *
 * @param reason Short cause code, e.g. 'invalid-format'.
 */
export function apiKeyError(reason: string): string {
  return `API key rejected: ${reason}`;
}
