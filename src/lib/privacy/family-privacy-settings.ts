/**
 * v445 phase 2: per-family relationship-privacy settings plus posthumous
 * privacy. A PURE module: no external imports, no side effects, easy to test.
 *
 * Two separate settings that do not override each other:
 * - relationshipSteps: N relationship-distance steps (1..12, default 2)
 *   used by phase 1 read enforcement in place of the
 *   DEFAULT_RELATIONSHIP_DISTANCE_LIMIT constant.
 * - posthumousYears: N years after death (0..100, default 30); a deceased
 *   member past this limit reads in full, below it the phase 1 living-rule
 *   still applies.
 *
 * relationshipMode: "redact-full" (full detail redaction beyond reach,
 * phase 1 fallback) OR "name-only" (name only). The mode determines the
 * response payload of paths beyond the distance limit.
 */

/** Default N steps, the same as DEFAULT_RELATIONSHIP_DISTANCE_LIMIT in phase 1. */
export const DEFAULT_RELATIONSHIP_STEPS = 2

/** Valid range for N steps (inclusive). */
export const RELATIONSHIP_STEPS_MIN = 1
export const RELATIONSHIP_STEPS_MAX = 12

/** Default N posthumous years and its valid range (inclusive). */
export const DEFAULT_POSTHUMOUS_YEARS = 30
export const POSTHUMOUS_YEARS_MIN = 0
export const POSTHUMOUS_YEARS_MAX = 100

export type RelationshipPrivacyMode = 'redact-full' | 'name-only'

export const RELATIONSHIP_MODES: RelationshipPrivacyMode[] = ['redact-full', 'name-only']

/** Settings shape used by enforcement and the UI. */
export interface FamilyPrivacySettingsValue {
  relationshipSteps: number
  relationshipMode: RelationshipPrivacyMode
  posthumousYears: number
}

/** Default settings when the family has no row yet. */
export function defaultFamilyPrivacySettings(): FamilyPrivacySettingsValue {
  return {
    relationshipSteps: DEFAULT_RELATIONSHIP_STEPS,
    relationshipMode: 'redact-full',
    posthumousYears: DEFAULT_POSTHUMOUS_YEARS,
  }
}

/**
 * Validate N steps. Returns null when valid, otherwise an i18n message key.
 * The message is returned as a code so the UI picks the language.
 */
export function validateRelationshipSteps(raw: unknown): string | null {
  if (typeof raw !== 'number' || !Number.isInteger(raw)) {
    return 'relationshipPrivacy.error.invalidNumber'
  }
  if (raw < RELATIONSHIP_STEPS_MIN || raw > RELATIONSHIP_STEPS_MAX) {
    return 'relationshipPrivacy.error.stepsOutOfRange'
  }
  return null
}

/**
 * Validate N posthumous years. Returns null when valid, otherwise an i18n code.
 */
export function validatePosthumousYears(raw: unknown): string | null {
  if (typeof raw !== 'number' || !Number.isInteger(raw)) {
    return 'relationshipPrivacy.error.invalidNumber'
  }
  if (raw < POSTHUMOUS_YEARS_MIN || raw > POSTHUMOUS_YEARS_MAX) {
    return 'relationshipPrivacy.error.posthumousOutOfRange'
  }
  return null
}

/** Validate the mode. Returns null when valid, otherwise an i18n code. */
export function validateRelationshipMode(raw: unknown): string | null {
  if (typeof raw !== 'string' || !RELATIONSHIP_MODES.includes(raw as RelationshipPrivacyMode)) {
    return 'relationshipPrivacy.error.invalidMode'
  }
  return null
}

/**
 * Normalize the settings body into valid values or an error list.
 * No throw: the caller picks the response. Partial: fields not sent are not
 * normalized (undefined in the result).
 */
export interface NormalizeSettingsResult {
  value?: Partial<FamilyPrivacySettingsValue>
  errors: string[]
}

export function normalizeFamilyPrivacySettings(body: unknown): NormalizeSettingsResult {
  const errors: string[] = []
  const value: Partial<FamilyPrivacySettingsValue> = {}
  const src = (body ?? {}) as Record<string, unknown>

  if (src['relationshipSteps'] !== undefined) {
    const err = validateRelationshipSteps(src['relationshipSteps'])
    if (err) errors.push(err)
    else value.relationshipSteps = src['relationshipSteps'] as number
  }
  if (src['relationshipMode'] !== undefined) {
    const err = validateRelationshipMode(src['relationshipMode'])
    if (err) errors.push(err)
    else value.relationshipMode = src['relationshipMode'] as RelationshipPrivacyMode
  }
  if (src['posthumousYears'] !== undefined) {
    const err = validatePosthumousYears(src['posthumousYears'])
    if (err) errors.push(err)
    else value.posthumousYears = src['posthumousYears'] as number
  }

  return { value, errors }
}

/**
 * Posthumous privacy, a pure date function.
 *
 * Rule: a member with a deathDate reads in FULL after N years since the date
 * of death. An empty deathDate means it is treated as the living-rule (death
 * not recorded yet) and returns false.
 *
 * Inclusive boundary at exactly N years: a death age >= N years counts as past
 * the limit (the Nth death anniversary already passes on that comparison date).
 * The time reference is now as a Date, not the system clock, so tests can be
 * deterministic.
 */
export function isPosthumouslyPublic(
  deathDate: string | null | undefined,
  posthumousYears: number,
  now: Date,
): boolean {
  if (!deathDate || typeof deathDate !== 'string') return false
  const parsed = new Date(`${deathDate}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return false
  const cutoff = new Date(parsed)
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() + posthumousYears)
  return now.getTime() >= cutoff.getTime()
}
