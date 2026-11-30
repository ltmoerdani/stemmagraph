import type { KinshipKind, RelationshipResult } from './kinship-calc'

/**
 * Narrative kinship phrase from a canonicalRelationship result.
 *
 * Pure function: reads only kind + depth, with no import of server, prisma,
 * schema, store, or react. RelationshipResult carries no gender data,
 * so depth-1 labels use a deterministic neutral pair following the
 * notes/310 vocabulary (ayah atau ibu, suami atau istri, kakak atau adik).
 * A kind outside the vocabulary returns a fallback phrase without throwing.
 */
export function kinshipPhrase(result: RelationshipResult, lang: 'id' | 'en'): string {
  switch (result.kind as KinshipKind) {
    case 'self':
      return lang === 'id' ? 'Anda sendiri' : 'yourself'
    case 'partner':
      return lang === 'id' ? 'suami atau istri' : 'husband or wife'
    case 'parent':
      return lang === 'id' ? 'ayah atau ibu' : 'father or mother'
    case 'child':
      return lang === 'id' ? 'anak laki-laki atau anak perempuan' : 'son or daughter'
    case 'sibling':
      return lang === 'id' ? 'kakak atau adik' : 'older or younger sibling'
    case 'grandparent':
      return lang === 'id' ? 'kakek atau nenek' : 'grandfather or grandmother'
    case 'grandchild':
      return lang === 'id' ? 'cucu' : 'grandson or granddaughter'
    case 'parent-sibling':
      return lang === 'id'
        ? 'paman atau bibi (saudara ayah atau ibu)'
        : "uncle or aunt (parent's sibling)"
    case 'sibling-child':
      return lang === 'id'
        ? 'keponakan (anak saudara)'
        : "nephew or niece (sibling's child)"
    case 'cousin':
      return lang === 'id' ? 'sepupu' : 'cousin'
    case 'ancestor':
      return ancestorPhrase(result.depth, lang)
    case 'descendant':
      return descendantPhrase(result.depth, lang)
    case 'unrelated':
      return lang === 'id' ? 'tidak ada hubungan kekerabatan' : 'no known relationship'
    case 'property':
      return lang === 'id' ? 'harta mas kawin' : 'bridewealth property'
    case 'pernikahan':
      return lang === 'id' ? 'relasi karena perkawinan' : 'affinal relation'
    default:
      return lang === 'id' ? 'hubungan tidak dikenal' : 'unknown relationship'
  }
}

/** Ancestor: depth 2 grandfather or grandmother, 3 buyut, 4 canggah, otherwise generic. */
function ancestorPhrase(depth: number | undefined, lang: 'id' | 'en'): string {
  const d = depth ?? 1
  if (lang === 'id') {
    if (d <= 2) return 'kakek atau nenek'
    if (d === 3) return 'buyut'
    if (d === 4) return 'canggah'
    return `leluhur ${d} generasi`
  }
  if (d <= 2) return 'grandfather or grandmother'
  return `${'great-'.repeat(d - 2)}grandparent`
}

/** Descendant: depth 2 cucu, 3 cicit, otherwise generic. */
function descendantPhrase(depth: number | undefined, lang: 'id' | 'en'): string {
  const d = depth ?? 1
  if (lang === 'id') {
    if (d <= 2) return 'cucu'
    if (d === 3) return 'cicit'
    return `keturunan ${d} generasi`
  }
  if (d <= 2) return 'grandson or granddaughter'
  return `${'great-'.repeat(d - 2)}grandchild`
}
