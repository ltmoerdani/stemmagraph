/**
 * Central polysemy guard for resolveAlias (v254).
 *
 * Blocks idiom compound phrases, non-relation homographs, and non-relation
 * derivatives BEFORE the kinship map lookup. PURE module: no I/O, no network
 * or storage dependency, no imports from other modules.
 *
 * Phrase sources (dual-source pattern gel26 gel27 rev 2, accessed 15 Oct 2026):
 * KBBI III mirror kbbi.web.id plus Wiktionary ID via api.php revid.
 * The phrases putra mahkota, putri malu, putri boyongan have no KBBI lemma
 * (the mirror replies with a landing page); putri malu is locked to Wiktionary ID
 * pageid 116302 revid 1268393 (Mimosa pudica, a botanical meaning, not a relation).
 *
 * Blacklist structure: const array, one entry per line, easy to extend.
 * Adding an entry does NOT change the map total (the guard adds no lemma);
 * map total 140 as of gel38 (ayah angkat lemma; gel37 orang tua angkat lemma,
 * gel36 anak asuh lemma, gel35 orang tua asuh lemma), blacklist 11 phrases.
 */

/**
 * Blacklist of idiom compound phrases and non-relation derivatives.
 * One entry per line; add new entries on the last line.
 */
const POLISEMI_BLACKLIST: readonly string[] = [
  // putra mahkota: no KBBI lemma (mirror accessed 15 Oct 2026); court culture
  // meaning, not a standard kinship term (putra is already in the map).
  'putra mahkota',
  // putri malu: no KBBI lemma (mirror replies with landing page); Wiktionary ID
  // pageid 116302 revid 1268393 = Mimosa pudica, botanical meaning.
  'putri malu',
  // putri boyongan: no KBBI lemma (mirror replies with landing page); idiom
  // for a habit of moving around, not a kinship relation.
  'putri boyongan',
  // berputra: verb derivative (meN- + putra), not a relation noun lemma;
  // the putra polysemy guard in kinship-aliases already flags this derivative.
  'berputra',
  // berputri: verb derivative (meN- + putri), following the berputra pattern.
  'berputri',
  // cicit2: KBBI III homograph ci·cit2, onomatopoeia imitating the sound of mice
  // and baby birds; the relation uses ci·cit1 (the cicit key is already in the map).
  'cicit2',
  // canggah1: KBBI III homograph cang·gah1, a pole or branching bough
  // (traditional weapon); the relation uses KBBI VI cang.gah2 (key canggah).
  'canggah1',
  // bebuyutan: idiom meaning lasting across generations, not a per-person
  // relation; the buyut entry in the map is untouched.
  'bebuyutan',
  // berabang: ber- derivative of abang (gel28), not a relation noun lemma;
  // KBBI III mirror abang, derivative section ber-a-bang v (to have an elder brother;
  // to address as elder brother), Wiktionary ID section Derivative berabang.
  'berabang',
  // mengasuh: meN- verb derivative of asuh following the berputra berputri berabang pattern, not a relation noun lemma (gel35).
  'mengasuh',
  // mengangkat: meN- verb derivative of angkat following the berputra mengasuh pattern, not a relation noun lemma (gel37);
  // the only valid phrase in the map is orang tua angkat (noun, KBBI VI), the verb mengangkat is not a relation.
  'mengangkat',
]

/** Local phrase normalization, same semantics as normalize in kinship-aliases: trim, lowercase, strip middle dot, collapse spaces. */
function normalizePhrase(phrase: string): string {
  return phrase
    .trim()
    .toLowerCase()
    .replace(/\u00B7/g, '')
    .replace(/\s+/g, ' ')
}

/**
 * Polysemy guard: return the normalized phrase when it passes, or null
 * when the phrase is in the polysemy blacklist. PURE function.
 */
export function polisemiGuard(phrase: string): string | null {
  const key = normalizePhrase(phrase)
  if (POLISEMI_BLACKLIST.includes(key)) {
    return null
  }
  return key
}
