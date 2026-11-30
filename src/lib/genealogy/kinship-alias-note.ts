import { resolveAlias, type AliasEntry } from './kinship-aliases'
import { KINSHIP_LABELS } from './kinship-labels'
import type { KinshipKind } from './kinship-calc'
/**
 * Regional alias note: local forms of address are mapped to the standard
 * national label plus region/register metadata from the alias table (v176-ii).
 * Pure module: no i18n, store, or react imports. UI consumers format it themselves.
 */
export interface AliasDisplay {
  label: string
  note: string | null
  region: string | null
  register: 'hormat' | 'netral' | null
}

/**
 * Return the alias note for a kinship phrase, or null when the phrase
 * is the standard label itself or is not recognized.
 */
export function aliasNoteForPhrase(phrase: string, locale: 'id' | 'en' = 'id'): string | null {
  const entry: AliasEntry | null = resolveAlias(phrase)
  if (entry === null) return null
  if (!isRegionalAlias(entry)) return null

  const label = labelFor(entry.kind, locale)
  // Region appears in the note only for the honorific register (early commit test contract:
  // neutral aki without a region in the text, honorific eyang with the Java region).
  const parts: string[] = [entry.register === 'hormat' ? 'honorific term' : 'regional term']
  if (entry.register === 'hormat' && entry.region !== undefined) {
    parts.push(`(${entry.region})`)
  }

  return `${parts.join(' ')} for ${label}`
}

/** An entry counts as a regional alias when it carries a region, qualifier, or register. */
function isRegionalAlias(entry: AliasEntry): boolean {
  return (
    entry.region !== undefined ||
    entry.qualifier !== undefined ||
    entry.register !== undefined
  )
}

/** Standard label for a kind and locale, anchored on KINSHIP_LABELS. */
function labelFor(kind: KinshipKind, locale: 'id' | 'en'): string {
  const key: 'id' | 'en' = locale === 'en' ? 'en' : 'id'
  return KINSHIP_LABELS[kind][key]
}

/**
 * Build the alias display structure: the standard national label as the main
 * value, the regional note as a complement.
 */
export function aliasDisplay(phrase: string, locale: 'id' | 'en' = 'id'): AliasDisplay | null {
  const entry: AliasEntry | null = resolveAlias(phrase)
  if (entry === null) return null

  const regional = isRegionalAlias(entry)
  // An explicit note (e.g. a homonym) takes precedence; a regional note only
  // fills in when there is no explicit note.
  const note = entry.note ?? (regional ? aliasNoteForPhrase(phrase, locale) : null)
  return {
    label: labelFor(entry.kind, locale),
    note,
    region: entry.region ?? null,
    register: entry.register ?? null,
  }
}
