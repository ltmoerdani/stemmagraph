/**
 * Media by type (v360 phase i): pure module for the GEDCOM media type
 * distribution, family statistics pillar of VISION-stemmagraph. Anchor:
 * wt_statistic.php line 626 getMediaByType(), media objects grouped by
 * recorded source-media type, most frequent first, keyed by raw GEDCOM type
 * token; token-to-label translation is done by the view. Structural pattern
 * reference: divorces-by-century v347 (null goes into the undated counter),
 * not a code copy. No server/ imports, no prisma, no fetch, no I/O: a pure
 * transformation of an array into numbers.
 *
 * Contract: computeMediaByType(media) accepts a list with ONE entry per media
 * object { mediaId: string; typeToken: string | null }. A null typeToken
 * means media without a recorded type: VALID, counted in undatedCount, not an
 * error. The token is kept RAW per the keyed by raw token anchor: NO case
 * folding (IMAGE and image are two different buckets), NO trim, NO other
 * normalization.
 * Output:
 *   tokens: array { token, count } ordered count desc, tie-break token
 *   localeCompare asc (deterministic, pattern v349 through v359); only tokens
 *   with count >= 1 appear;
 *   undatedCount: number of entries with a null typeToken;
 *   total: input length, equal to sum counts + undatedCount.
 *
 * A duplicate mediaId across entries is VALID and still counted per entry:
 * the module counts media objects, not unique ids.
 *
 * Strict indexed parsing (prefix media-by-type, pattern v349 through v359):
 * media not an array, entry not an object, mediaId not a string or an empty
 * string, typeToken not a string and not null, or an empty-string token all
 * THROW an indexed Error instead of being silently filtered.
 *
 * Deterministic: counts accumulate per token in a Map then sort by count desc
 * with a localeCompare asc tie-break, so input order does not affect the
 * output content. No randomness, no system clock, no I/O on the data path.
 */

export interface MediaEntry {
  mediaId: string
  typeToken: string | null
}

export interface MediaByTypeResult {
  tokens: { token: string, count: number }[]
  undatedCount: number
  total: number
}

const ERROR_PREFIX = 'media-by-type'

export function computeMediaByType(media: unknown): MediaByTypeResult {
  if (!Array.isArray(media)) {
    throw new Error(`${ERROR_PREFIX}: input media must be an array`)
  }

  const counts = new Map<string, number>()
  let undatedCount = 0

  media.forEach((entry, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      throw new Error(`${ERROR_PREFIX}: entry at index ${index} is not an object`)
    }
    const item = entry as Record<string, unknown>
    if (typeof item.mediaId !== 'string') {
      throw new Error(
        `${ERROR_PREFIX}: entry at index ${index} mediaId must be a string`,
      )
    }
    if (item.mediaId.length === 0) {
      throw new Error(
        `${ERROR_PREFIX}: entry at index ${index} mediaId must not be an empty string`,
      )
    }
    if (item.typeToken === null) {
      undatedCount += 1
      return
    }
    if (typeof item.typeToken !== 'string') {
      throw new Error(
        `${ERROR_PREFIX}: entry at index ${index} typeToken must be a string or null`,
      )
    }
    if (item.typeToken.length === 0) {
      throw new Error(
        `${ERROR_PREFIX}: entry at index ${index} typeToken must not be an empty string`,
      )
    }
    counts.set(item.typeToken, (counts.get(item.typeToken) ?? 0) + 1)
  })

  const tokens = [...counts.keys()]
    .map((token) => ({ token, count: counts.get(token) as number }))
    .sort((a, b) => b.count - a.count || a.token.localeCompare(b.token))

  const total = media.length

  return { tokens, undatedCount, total }
}
