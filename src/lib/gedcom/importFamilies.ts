// GEDCOM 7.0 import: parses FAM records from a GEDCOM 7.0 string into
// plain, lossless family summaries (S1F5-B).
//
// Parsing discipline mirrors the exporter (exportGedcom70.ts) and the
// sibling importer (importIndividuals.ts, S1F5-A): input goes through the
// same vendored tag-oriented GEDCStruct layer
// (src/lib/gedcom/vendor/gedcstruct.js, dialect g7ConfGEDC) so the
// fromString/toString round-trip guarantee covers the family import path
// too. There is no hand-rolled line splitter anywhere in this file.
//
// Scope (S1F5-B, deliberately narrow):
//   - FAM records only: xref, HUSB, WIFE, CHIL (array, in file order),
//     MARR DATE via parseEventDate, MARR PLAC via placePayload, DIV DATE
//     via parseEventDate, RESN payload verbatim (no enum normalization,
//     no mapping; same discipline as importIndividuals.ts).
//   - FAMS/FSEM/FAMC pointers are ignored here on purpose: they are
//     derivable from the INDI/FAM record pairs themselves, so keeping
//     them would duplicate state.
//   - Output is a summary, NOT a FamilyMemberRecord: this lib never
//     fabricates treeId/generation/maritalStatus. Mapping decisions
//     belong to the wiring layer, not the parser.
//
// Purity contract (same family as parseEventDate/placePayload):
//   - Pure functions: no DB, no env, no network, no side effects. The
//     pure-core rule (no commercial code) applies: this parser only
//     reads genealogical payloads and never touches monetization.
//   - Never throws on malformed GEDCOM: the vendor parser logs broken
//     lines via the optional logger and skips them; FAM records without
//     a usable xref are skipped honestly; absent/empty payloads stay
//     undefined; dates go through parseEventDate which also never throws.

import { GEDCStruct, g7ConfGEDC } from './vendor/gedcstruct.js'
import { parseEventDateExt, dateSubstructureViolation } from './parseEventDateExt'
import type { ParsedEventDateExt } from './parseEventDateExt'
import { placePayload } from './placePayload'
import { parseNoLines } from './no-assertion'
import type { ParsedNoAssertion } from './no-assertion'
import { citationsOf } from './citation'
import type { ParsedCitation } from './citation'
import { resolvePedi, resolveAdop } from './relationship-enum'
import type { EnumResolution, Pedi, AdopValue } from './relationship-enum'

/** One parsed FAM record: raw payloads plus structured event dates. */
export interface ImportedFamily {
  /** FAM xref (without @), or undefined when the record has none. */
  xref: string | undefined
  /** HUSB pointer payload (xref of husband INDI), or undefined when absent/empty; first occurrence wins. */
  husband: string | undefined
  /** WIFE pointer payload (xref of wife INDI), or undefined when absent/empty; first occurrence wins. */
  wife: string | undefined
  /** CHIL pointer payloads in file order, no dedup, no fabrication. */
  children: string[]
  /** MARR.DATE through parseEventDate, or undefined when absent/empty. */
  marriageDate: ParsedEventDateExt | undefined
  /** MARR.PLAC through placePayload, or undefined when absent/empty. */
  marriagePlace: string | undefined
  /** DIV.DATE through parseEventDate, or undefined when absent/empty. */
  divorceDate: ParsedEventDateExt | undefined
  /** RESN verbatim utuh apa adanya (bisa multi-nilai seperti 'CONFIDENTIAL, LOCKED'), undefined bila FAM nihil RESN. */
  resn?: string
  /** NO assertions level record FAM via parseNoLines (payload mentah diteruskan, tanpa normalisasi), kosong bila record nihil NO. */
  noAssertions?: ParsedNoAssertion[]
  /** Sitasi SOUR event-level verbatim (MARR/DIV), tanpa normalisasi payload; kosong bila event nihil SOUR. */
  citations?: ParsedCitation[]
  /**
   * Wiring PEDI dan ADOP-FAMC per CHIL (v159 fase iii-b): satu entri per
   * struktur CHIL in-order. fam = xref record FAM tanpa @. pedi dari
   * substructure PEDI (verbatim lewat resolvePedi; PHRASE menimpa field
   * phrase bila ada). adop dari enum ADOP di ADOP.FAMC bila ada
   * (resolveAdop). Entri tanpa PEDI/ADOP tetap dibuat; children tetap
   * array pointer pola lama.
   */
  childLinks?: ChildLink[]
}

/** Satu entri wiring CHIL: pointer keluarga plus resolusi PEDI/ADOP opsional. */
export interface ChildLink {
  /** FAM xref (tanpa @) milik keluarga tempat CHIL ini terdaftar. */
  fam: string
  /** Resolusi PEDI verbatim (resolvePedi), undefined bila nihil PEDI. */
  pedi?: EnumResolution<Pedi>
  /** Resolusi enum ADOP.FAMC (resolveAdop), undefined bila nihil. */
  adop?: EnumResolution<AdopValue>
}

/** First direct substructure with the given tag, or undefined. */
function subWithTag(
  sup: GEDCStruct | undefined,
  tag: string,
): GEDCStruct | undefined {
  return sup?.sub.find((s) => s.tag === tag)
}

/** String payload of a structure, or undefined for absent/non-string/empty. */
function payloadOf(struct: GEDCStruct | undefined): string | undefined {
  const p = struct?.payload
  return typeof p === 'string' && p !== '' ? p : undefined
}

/**
 * Pointer payload (HUSB/WIFE/CHIL): the vendor resolves a pointer to its
 * target record, so the xref comes from the target's xref_id. Unresolvable
 * pointers are dropped by the vendor itself (with a log); this helper
 * stays honest and never fabricates an xref.
 */
function pointerOf(struct: GEDCStruct | undefined): string | undefined {
  const p = struct?.payload
  return p instanceof GEDCStruct ? (p.xref_id ?? undefined) : undefined
}

/**
 * Event date of an MARR/DIV structure (v459b): through parseEventDateExt
 * (never throws), menangkap periode FROM/TO, phrase INT, dan kalender.
 * Substructure TIME pada DatePeriod ditolak fail-closed sesuai spec
 * type-Date: hasil dateOf menjadi undefined, tanpa crash.
 */
function dateOf(event: GEDCStruct | undefined): ParsedEventDateExt | undefined {
  const dateStruct = subWithTag(event, 'DATE')
  if (dateStruct === undefined) return undefined
  const raw = payloadOf(dateStruct)
  if (raw === undefined) return undefined
  const hasTime = dateStruct.sub.some((s) => s.tag === 'TIME')
  const parsed = parseEventDateExt(raw)
  if (dateSubstructureViolation(parsed, hasTime) !== null) {
    return undefined
  }
  return parsed
}

/** Place payload of an MARR structure through placePayload (sanitized). */
function placeOf(event: GEDCStruct | undefined): string | undefined {
  const raw = payloadOf(subWithTag(event, 'PLAC'))
  return raw === undefined ? undefined : placePayload(raw)
}

/**
 * Wiring PEDI/ADOP-FAMC untuk satu CHIL (v159 fase iii-b): payload mentah
 * diverbatim lalu lewat resolvePedi/resolveAdop (case-sensitive, tanpa
 * normalisasi; nilai asing jadi phrase utuh, tak pernah throw). PHRASE di
 * bawah PEDI menimpa field phrase bila ada. Enum ADOP dibaca dari
 * substructure FAMC di bawah event ADOP; ADOP tanpa FAMC/enum diabaikan.
 */
function childLinkOf(child: GEDCStruct, famXref: string): ChildLink {
  const link: ChildLink = { fam: famXref }
  const pedi = subWithTag(child, 'PEDI')
  if (pedi) {
    const res = resolvePedi(payloadOf(pedi) ?? '')
    const phrase = payloadOf(subWithTag(pedi, 'PHRASE'))
    link.pedi = phrase === undefined ? res : { ...res, phrase }
  }
  const adopEvent = subWithTag(child, 'ADOP')
  const famc = subWithTag(adopEvent, 'FAMC')
  const adopRaw = payloadOf(subWithTag(famc, 'ADOP'))
  if (adopRaw !== undefined) link.adop = resolveAdop(adopRaw)
  return link
}

/**
 * Serializes one NO subtree back to depth-tagged lines so parseNoLines
 * can do its job on the exact payloads as written. Payloads are passed
 * through verbatim: no normalization, same discipline as RESN.
 */
function noLinesOf(no: GEDCStruct, depth: number): string[] {
  const line = `${depth} ${no.tag}${typeof no.payload === 'string' && no.payload !== '' ? ` ${no.payload}` : ''}`
  return [line, ...no.sub.flatMap((s) => noLinesOf(s, depth + 1))]
}

/** NO assertions of a FAM record via parseNoLines (pure, never throws). */
function noAssertionsOf(record: GEDCStruct): ParsedNoAssertion[] {
  const lines = record.sub
    .filter((s) => s.tag === 'NO')
    .flatMap((s) => noLinesOf(s, 1))
  return lines.length === 0 ? [] : parseNoLines(lines).assertions
}

/**
 * Parses GEDCOM 7.0 text and returns one ImportedFamily per FAM record,
 * in file order. Non-FAM records are ignored. FAM records without a
 * usable xref are skipped honestly (noted via the optional logger, no
 * exception raised). The optional logger also receives vendor parse
 * diagnostics (line, message).
 */
export function importFamilies(
  gedcom: string,
  logger?: (msg: string) => void,
): ImportedFamily[] {
  const records = GEDCStruct.fromString(gedcom, g7ConfGEDC, logger)
  const out: ImportedFamily[] = []
  for (const record of records) {
    if (record.tag !== 'FAM') continue
    if (typeof record.xref_id !== 'string') {
      logger?.('skip FAM record without xref')
      continue
    }
    // Const agar narrowing tipe xref_id bertahan di dalam callback map.
    const famXref: string = record.xref_id
    const marr = subWithTag(record, 'MARR')
    const div = subWithTag(record, 'DIV')
    const childStructs = record.sub.filter((s) => s.tag === 'CHIL')
    const children = childStructs
      .map((s) => pointerOf(s))
      .filter((p): p is string => p !== undefined)
    const childLinks = childStructs
      .map((s) => childLinkOf(s, famXref))
      .filter((l) => l.pedi !== undefined || l.adop !== undefined)
    out.push({
      xref: record.xref_id,
      husband: pointerOf(subWithTag(record, 'HUSB')),
      wife: pointerOf(subWithTag(record, 'WIFE')),
      children,
      childLinks,
      marriageDate: dateOf(marr),
      marriagePlace: placeOf(marr),
      divorceDate: dateOf(div),
      resn: payloadOf(subWithTag(record, 'RESN')),
      noAssertions: noAssertionsOf(record),
      citations: [...citationsOf(marr), ...citationsOf(div)],
    })
  }
  return out
}
