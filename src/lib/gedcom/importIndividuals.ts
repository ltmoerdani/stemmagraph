// GEDCOM 7.0 import: parses INDI records from a GEDCOM 7.0 string into
// plain, lossless individual summaries (S1F5-A).
//
// Parsing discipline mirrors the exporter (exportGedcom70.ts): input goes
// through the same vendored tag-oriented GEDCStruct layer
// (src/lib/gedcom/vendor/gedcstruct.js, dialect g7ConfGEDC) so the
// fromString/toString round-trip guarantee covers the import path too.
// There is no hand-rolled line splitter anywhere in this file.
//
// Scope (S1F5-A, deliberately narrow):
//   - INDI records only: xref, NAME, SEX, BIRT (DATE/PLAC), DEAT (DATE/PLAC).
//   - FAM/HEAD/SOUR/OBJE records are ignored here; relationships and media
//     wiring are follow-up items (S1F5-B onward).
//   - Output is a summary, NOT a FamilyMemberRecord: this lib never
//     fabricates treeId/generation/maritalStatus, and it keeps the raw SEX
//     payload instead of guessing a model gender. Mapping decisions belong
//     to the wiring layer, not the parser.
//
// Purity contract (same family as parseEventDate/placePayload):
//   - Pure functions: no DB, no env, no network, no side effects. The
//     pure-core rule (no commercial code) applies: this parser only reads
//     genealogical payloads and never touches monetization concerns.
//   - Never throws on malformed GEDCOM: the vendor parser logs broken
//     lines via the optional logger and skips them; empty payloads stay
//     undefined; dates go through parseEventDate which also never throws.

import { GEDCStruct, g7ConfGEDC } from './vendor/gedcstruct.js'
import { parseEventDateExt, dateSubstructureViolation } from './parseEventDateExt'
import type { ParsedEventDateExt } from './parseEventDateExt'
import { placePayload } from './placePayload'
import { parseNoLines } from './no-assertion'
import type { ParsedNoAssertion } from './no-assertion'
import { citationsOf } from './citation'
import type { ParsedCitation } from './citation'
import { parseFamcStat } from './famcStat'
import type { FamcStatResult } from './famcStat'
import { resolveAssoRole } from './assoRole'
import type { ParsedAssociation } from './assoRole'

/** One parsed INDI record: raw payloads plus structured event dates. */
export interface ImportedIndividual {
  /** Recommended xref of the INDI record (without @), or undefined when the record has none. */
  xref: string | undefined
  /** NAME payload as written (may be the redacted "[Living]" text), or undefined when absent. */
  name: string | undefined
  /** SEX payload as written ('M'/'F'/'X' on our own exports), or undefined when absent. */
  sex: string | undefined
  /** BIRT.DATE through parseEventDate, or undefined when absent/empty. */
  birthDate: ParsedEventDateExt | undefined
  /** BIRT.PLAC through placePayload, or undefined when absent/empty. */
  birthPlace: string | undefined
  /** DEAT.DATE through parseEventDate, or undefined when absent/empty. */
  deathDate: ParsedEventDateExt | undefined
  /** DEAT.PLAC through placePayload, or undefined when absent/empty. */
  deathPlace: string | undefined
  /** RESN payload verbatim (mapping is the consumer's job, not this parser), or undefined when absent. */
  resn?: string | undefined
  /** NO assertions from parseNoLines (raw payload passed through, no normalization), empty when the record has no NO. */
  noAssertions?: ParsedNoAssertion[]
  /** Event-level SOUR citations verbatim (BIRT/DEAT), no payload normalization; empty when the event has no SOUR. */
  citations?: ParsedCitation[]
  /** Child-parent FAMC relations, one entry per pointered FAMC, in document order; empty when the record has no FAMC. */
  famcStat?: ImportedFamcStat[]
  /** Record-level ASSO associations (v405), in document order; empty when the record has no ASSO with ROLE. */
  associations?: ParsedAssociation[]
}

/** One FAMC relation: FAM pointer without @, plus the STAT parse result via parseFamcStat. */
export interface ImportedFamcStat {
  /** FAMC pointer verbatim without the @ signs (e.g. '@F1@' becomes 'F1'). */
  fam: string
  /** parseFamcStat result: the enum value or nil, plus warnings. */
  stat: FamcStatResult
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
 * Event date of a BIRT/DEAT structure (v459b): through parseEventDateExt
 * (never throws), capturing FROM/TO periods, INT phrases, and calendars.
 * A TIME sub-structure on DatePeriod is rejected fail-closed per the
 * type-Date spec: the dateOf result becomes undefined plus a log, no crash,
 * and no illegal shape is stored.
 */
// v465-C2: the PHRASE substructure under DATE (v7 canonical shape, payload
// DATE may be empty) is bridged to the v459b inline INT convention so the phrase
// content passes the raw exporter path verbatim.
function dateOf(event: GEDCStruct | undefined): ParsedEventDateExt | undefined {
  const dateStruct = subWithTag(event, 'DATE')
  const phraseSub = dateStruct === undefined ? undefined : dateStruct.sub.find((s) => s.tag === 'PHRASE')
  const phraseText = phraseSub === undefined ? undefined : payloadOf(phraseSub)
  if (phraseText !== undefined && phraseText !== '') {
    return {
      dateKind: 'PHRASE',
      originalDateString: `INT ${phraseText}`,
      phrase: phraseText,
    }
  }
  const raw = payloadOf(dateStruct)
  if (dateStruct === undefined || raw === undefined) return undefined
  const hasTime = dateStruct.sub.some((s) => s.tag === 'TIME')
  const parsed = parseEventDateExt(raw)
  if (dateSubstructureViolation(parsed, hasTime) !== null) {
    return undefined
  }
  return parsed
}

/** Place payload of a BIRT/DEAT structure through placePayload (sanitized). */
function placeOf(event: GEDCStruct | undefined): string | undefined {
  const raw = payloadOf(subWithTag(event, 'PLAC'))
  return raw === undefined ? undefined : placePayload(raw)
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

/** NO assertions of an INDI record via parseNoLines (pure, never throws). */
function noAssertionsOf(record: GEDCStruct): ParsedNoAssertion[] {
  const lines = record.sub
    .filter((s) => s.tag === 'NO')
    .flatMap((s) => noLinesOf(s, 1))
  return lines.length === 0 ? [] : parseNoLines(lines).assertions
}

/** FAMC pointer as the target FAM record's xref_id, or undefined when absent. */
function famcPointerOf(famc: GEDCStruct): string | undefined {
  const target = famc.payload
  return target instanceof GEDCStruct ? target.xref_id : undefined
}

/** All FAMC links of an INDI as { fam, stat }, one entry per FAMC with a pointer. */
function famcStatsOf(record: GEDCStruct): ImportedFamcStat[] {
  const out: ImportedFamcStat[] = []
  for (const famc of record.sub) {
    if (famc.tag !== 'FAMC') continue
    const fam = famcPointerOf(famc)
    if (fam === undefined) continue
    out.push({ fam, stat: parseFamcStat(famc) })
  }
  return out
}

/**
 * ASSO payload as the target INDI xref, null for @VOID@, undefined for
 * non-pointer non-void payloads (skipped: not a legal association form).
 */
function assoXrefOf(asso: GEDCStruct): string | null | undefined {
  const p = asso.payload
  if (p instanceof GEDCStruct) return p.xref_id ?? null
  if (p === null) return null
  return undefined
}

/**
 * All ASSO associations of an INDI record (v405), in file order.
 * ROLE is mandatory under ASSO per spec: an ASSO without a ROLE sub
 * is skipped with an honest log line, never a throw. PHRASE is read
 * from inside ROLE. Payloads stay verbatim.
 */
function associationsOf(
  record: GEDCStruct,
  logger?: (msg: string) => void,
): ParsedAssociation[] {
  const out: ParsedAssociation[] = []
  for (const asso of record.sub) {
    if (asso.tag !== 'ASSO') continue
    const roleStruct = asso.sub.find((s) => s.tag === 'ROLE')
    if (roleStruct === undefined) {
      logger?.('ASSO without ROLE skipped (invalid per GEDCOM 7)')
      continue
    }
    const role = typeof roleStruct.payload === 'string' ? roleStruct.payload : ''
    const phrase = payloadOf(roleStruct.sub.find((s) => s.tag === 'PHRASE'))
    const xref = assoXrefOf(asso)
    if (xref === undefined) continue
    out.push({
      xref,
      role,
      roleResolved: resolveAssoRole(role),
      ...(phrase !== undefined ? { phrase } : {}),
    })
  }
  return out
}

/**
 * Parses GEDCOM 7.0 text and returns one ImportedIndividual per INDI
 * record, in file order. Non-INDI records are ignored. The optional
 * logger receives vendor parse diagnostics (line, message) without any
 * exception being raised.
 */
export function importIndividuals(
  gedcom: string,
  logger?: (msg: string) => void,
): ImportedIndividual[] {
  const records = GEDCStruct.fromString(gedcom, g7ConfGEDC, logger)
  const out: ImportedIndividual[] = []
  for (const record of records) {
    if (record.tag !== 'INDI') continue
    const birt = subWithTag(record, 'BIRT')
    const deat = subWithTag(record, 'DEAT')
    const entry: ImportedIndividual = {
      xref: record.xref_id,
      name: payloadOf(subWithTag(record, 'NAME')),
      sex: payloadOf(subWithTag(record, 'SEX')),
      birthDate: dateOf(birt),
      birthPlace: placeOf(birt),
      deathDate: dateOf(deat),
      deathPlace: placeOf(deat),
      resn: payloadOf(subWithTag(record, 'RESN')),
      noAssertions: noAssertionsOf(record),
      citations: [...citationsOf(birt), ...citationsOf(deat)],
    }
    // v159-iii-a: famcStat is optional and only present when the INDI has a
    // pointered FAMC, so the output shape for an INDI without FAMC stays
    // byte-shape identical to the old behaviour (existing deep-equality test contract).
    const famcStat = famcStatsOf(record)
    if (famcStat.length > 0) {
      entry.famcStat = famcStat
    }
    // v405: associations is optional and only present when the INDI has an
    // ASSO with ROLE; an INDI without ASSO does not change the output shape at all.
    const associations = associationsOf(record, logger)
    if (associations.length > 0) {
      entry.associations = associations
    }
    out.push(entry)
  }
  return out
}
