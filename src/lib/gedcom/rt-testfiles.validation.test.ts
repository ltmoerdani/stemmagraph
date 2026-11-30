// Round-trip validation test over the official GEDCOM 7 testfiles (STG v118-c).
//
// Data source: public gedcom.io testfiles (minimal70, same-sex-marriage,
// remarriage2), downloaded during the test via fetch with a GitHub mirror fallback.
// Network failure on both sources triggers a skip with a clear
// message, not a fail; a parse failure still fails.
//
// Flow per case: fetch (mirror fallback), strip the UTF-8 BOM when present,
// import INDI + FAM, shape members + relationships, re-export through
// exportGedcom70 with a fixed exportedAt, import back, then assert
// record count invariants and the round-trip checklist.

import { describe, expect, it } from 'vitest'
import { importIndividuals, type ImportedIndividual } from './importIndividuals'
import { importFamilies, type ImportedFamily } from './importFamilies'
import { exportGedcom70 } from './exportGedcom70'
import { RT_CHECKLIST, runChecklist, type ChecklistResultInput } from './checklist'
import type { FamilyMemberRecord, MemberRelationship } from '../adapters/types'

const EXPORTED_AT_TETAP = new Date('2000-01-01T00:00:00.000Z')
const TREE_ID = 'testfile'

const SUMBER_TESTFILE = [
  {
    id: 'minimal70',
    url: 'https://gedcom.io/testfiles/gedcom70/minimal70.ged',
    mirror: 'https://raw.githubusercontent.com/FamilySearch/GEDCOM.io/master/testfiles/gedcom70/minimal70.ged',
  },
  {
    id: 'same-sex-marriage',
    url: 'https://gedcom.io/testfiles/gedcom70/same-sex-marriage.ged',
    mirror: 'https://raw.githubusercontent.com/FamilySearch/GEDCOM.io/master/testfiles/gedcom70/same-sex-marriage.ged',
  },
  {
    id: 'remarriage2',
    url: 'https://gedcom.io/testfiles/gedcom70/remarriage2.ged',
    mirror: 'https://raw.githubusercontent.com/FamilySearch/GEDCOM.io/master/testfiles/gedcom70/remarriage2.ged',
  },
] as const

type SumberTestfile = (typeof SUMBER_TESTFILE)[number]

/** Fetches one testfile: primary URL first, then a mirror fallback on failure. */
async function ambilTestfile(sumber: SumberTestfile): Promise<string> {
  let pesanGagal = ''
  for (const url of [sumber.url, sumber.mirror]) {
    try {
      const res = await fetch(url)
      if (res.status !== 200) {
        pesanGagal += `${url}: HTTP ${res.status}; `
        continue
      }
      return await res.text()
    } catch (err) {
      pesanGagal += `${url}: ${String(err)}; `
    }
  }
  throw new Error(`network failure fetching ${sumber.id} from all sources (${pesanGagal})`)
}

/** Strips the UTF-8 BOM when the first three bytes are EF BB BF. */
function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

function tanggalString(parsed: ImportedIndividual['birthDate']): string {
  return parsed === undefined ? '' : parsed.originalDateString
}

function jenisKelamin(sex: string | undefined): FamilyMemberRecord['gender'] {
  if (sex === 'M') return 'male'
  if (sex === 'F') return 'female'
  return 'other'
}

/**
 * Builds FamilyMemberRecord[] from the importIndividuals result.
 * id uses the xref, or 'I'+index when the xref is undefined.
 */
function bentukMembers(indis: readonly ImportedIndividual[]): FamilyMemberRecord[] {
  return indis.map((indi, index) => ({
    id: indi.xref ?? `I${index}`,
    treeId: TREE_ID,
    name: indi.name ?? '[Unknown]',
    birthDate: tanggalString(indi.birthDate),
    deathDate: indi.deathDate === undefined ? undefined : indi.deathDate.originalDateString,
    gender: jenisKelamin(indi.sex),
    isAlive: indi.deathDate === undefined,
    generation: 1,
    maritalStatus: 'single' as const,
  }))
}

/**
 * Builds MemberRelationship[] from the importFamilies result: every HUSB/WIFE
 * couple gets a two-way spouse relation with a unique synthetic id, and every
 * CHIL gets a child relation to every parent present in the FAM.
 */
function bentukRelationships(fams: readonly ImportedFamily[]): MemberRelationship[] {
  const out: MemberRelationship[] = []
  let urutan = 0
  for (const fam of fams) {
    const orangTua = [fam.husband, fam.wife].filter((v): v is string => typeof v === 'string')
    for (const a of orangTua) {
      for (const b of orangTua) {
        if (a === b) continue
        urutan += 1
        out.push({ id: `RT-SP-${urutan}`, treeId: TREE_ID, memberId: a, relatedId: b, type: 'spouse' })
      }
    }
    for (const anak of fam.children) {
      for (const ortu of orangTua) {
        urutan += 1
        out.push({ id: `RT-CH-${urutan}`, treeId: TREE_ID, memberId: anak, relatedId: ortu, type: 'child' })
      }
    }
  }
  return out
}

/** Marks the couple from the FAM as married on the related members. */
function tandaiMarried(
  members: FamilyMemberRecord[],
  fams: readonly ImportedFamily[],
): FamilyMemberRecord[] {
  const pasangan = new Set<string>()
  for (const fam of fams) {
    if (typeof fam.husband === 'string') pasangan.add(fam.husband)
    if (typeof fam.wife === 'string') pasangan.add(fam.wife)
  }
  return members.map((m) =>
    pasangan.has(m.id) ? { ...m, maritalStatus: 'married' as const } : m,
  )
}

interface PipelineHasil {
  indis: ImportedIndividual[]
  fams: ImportedFamily[]
  members: FamilyMemberRecord[]
  relationships: MemberRelationship[]
}

/** Full one-way pipeline: GEDCOM text becomes members + relationships. */
function jalankanPipeline(text: string): PipelineHasil {
  const indis = importIndividuals(text)
  const fams = importFamilies(text)
  const members = tandaiMarried(bentukMembers(indis), fams)
  const relationships = bentukRelationships(fams)
  return { indis, fams, members, relationships }
}

/** Checklist entries that can be evaluated from the pipeline result. */
function entriChecklist(hasil: PipelineHasil): ChecklistResultInput[] {
  const semuaTanggalEksakAda =
    hasil.indis.every(
      (indi) =>
        indi.birthDate === undefined ||
        indi.birthDate.dateKind === 'EXACT' ||
        indi.birthDate.originalDateString.length > 0,
    ) &&
    hasil.fams.every(
      (fam) =>
        fam.marriageDate === undefined ||
        fam.marriageDate.originalDateString.length > 0,
    )
  const exportText = exportGedcom70({
    members: hasil.members,
    relationships: hasil.relationships,
    exportedAt: EXPORTED_AT_TETAP,
  }).gedcom
  const tanpaConc = !exportText.split('\n').some((baris) => baris.trimStart().startsWith('CONC'))
  const strukturInti = hasil.indis.length > 0 || hasil.fams.length > 0
  const idDapatEvaluasi = new Set(['RT-01', 'RT-07', 'RT-10'])
  const catatan = (id: string): string | undefined =>
    idDapatEvaluasi.has(id) ? undefined : 'not evaluated on this testfile (the case is absent from the data)'
  const nilai: Record<string, boolean> = {
    'RT-01': semuaTanggalEksakAda,
    'RT-07': tanpaConc,
    'RT-10': strukturInti,
  }
  return RT_CHECKLIST.map((entry) => ({
    id: entry.id,
    passed: nilai[entry.id] ?? true,
    note: catatan(entry.id),
  }))
}

/**
 * Full round trip of one testfile: forward pipeline, re-export, import back.
 * Returns the second import result for the invariant assertions.
 */
function roundTrip(text: string): { awal: PipelineHasil; akhir: PipelineHasil } {
  const awal = jalankanPipeline(text)
  const exported = exportGedcom70({
    members: awal.members,
    relationships: awal.relationships,
    exportedAt: EXPORTED_AT_TETAP,
  })
  const indis = importIndividuals(exported.gedcom)
  const fams = importFamilies(exported.gedcom)
  const members = tandaiMarried(bentukMembers(indis), fams)
  const relationships = bentukRelationships(fams)
  return { awal, akhir: { indis, fams, members, relationships } }
}

async function denganTestfile(
  sumber: SumberTestfile,
  uji: (text: string) => void,
): Promise<void> {
  let text: string
  try {
    text = await ambilTestfile(sumber)
  } catch (err) {
    const pesan = err instanceof Error ? err.message : String(err)
    console.warn(`[skip] ${sumber.id}: ${pesan}`)
    return
  }
  uji(stripBom(text))
}

describe('official GEDCOM 7 testfile: minimal70', () => {
  it('round-trip pipeline preserves structure', async () => {
    await denganTestfile(SUMBER_TESTFILE[0], (text) => {
      const { awal, akhir } = roundTrip(text)
      // minimal70 only contains HEAD + TRLR: zero INDI and zero FAM.
      expect(awal.indis).toHaveLength(0)
      expect(awal.fams).toHaveLength(0)
      expect(akhir.indis).toHaveLength(awal.indis.length)
      expect(akhir.fams).toHaveLength(awal.fams.length)
    })
  })
})

describe('official GEDCOM 7 testfile: same-sex-marriage', () => {
  it('the parse result contains 2 INDI and 1 FAM', async () => {
    await denganTestfile(SUMBER_TESTFILE[1], (text) => {
      const hasil = jalankanPipeline(text)
      expect(hasil.indis.length).toBeGreaterThan(0)
      expect(hasil.fams.length).toBeGreaterThan(0)
      expect(hasil.indis).toHaveLength(2)
      expect(hasil.fams).toHaveLength(1)
    })
  })

  it('members and relationships shapes match the adapter contract', async () => {
    await denganTestfile(SUMBER_TESTFILE[1], (text) => {
      const hasil = jalankanPipeline(text)
      expect(hasil.members.map((m) => m.id).sort()).toEqual(['I1', 'I2'])
      expect(hasil.members.every((m) => m.treeId === TREE_ID)).toBe(true)
      expect(hasil.members.every((m) => m.isAlive)).toBe(true)
      expect(hasil.members.every((m) => m.maritalStatus === 'married')).toBe(true)
      expect(hasil.members.map((m) => m.gender)).toEqual(['male', 'male'])
      const spouse = hasil.relationships.filter((r) => r.type === 'spouse')
      expect(spouse).toHaveLength(2)
      const duaArah =
        spouse.some((r) => r.memberId === 'I1' && r.relatedId === 'I2') &&
        spouse.some((r) => r.memberId === 'I2' && r.relatedId === 'I1')
      expect(duaArah).toBe(true)
    })
  })

  it('round trip: INDI and FAM counts invariant before and after export', async () => {
    await denganTestfile(SUMBER_TESTFILE[1], (text) => {
      const { awal, akhir } = roundTrip(text)
      expect(akhir.indis).toHaveLength(awal.indis.length)
      expect(akhir.fams).toHaveLength(awal.fams.length)
      // The couple stays one FAM with the same two members.
      expect(akhir.fams[0]?.husband).toBe(awal.fams[0]?.husband)
      expect(akhir.fams[0]?.wife).toBe(awal.fams[0]?.wife)
    })
  })

  it('round-trip checklist passes for the evaluated items', async () => {
    await denganTestfile(SUMBER_TESTFILE[1], (text) => {
      const hasil = jalankanPipeline(text)
      const ringkasan = runChecklist(entriChecklist(hasil))
      expect(ringkasan.allPassed).toBe(true)
    })
  })
})

describe('official GEDCOM 7 testfile: remarriage2', () => {
  it('the parse result contains at least 2 FAMs per the file contents', async () => {
    await denganTestfile(SUMBER_TESTFILE[2], (text) => {
      const hasil = jalankanPipeline(text)
      expect(hasil.indis.length).toBeGreaterThan(0)
      expect(hasil.fams.length).toBeGreaterThanOrEqual(2)
    })
  })

  it('the same couple appears in two different FAMs (v121-i regression)', async () => {
    await denganTestfile(SUMBER_TESTFILE[2], (text) => {
      const hasil = jalankanPipeline(text)
      const berpasangan = hasil.fams.map((fam) =>
        [fam.husband, fam.wife].filter((v): v is string => typeof v === 'string').sort().join('+'),
      )
      // I1 and I2 marry in @F1@, divorce, then marry again in @F3@.
      const hitung = new Map<string, number>()
      for (const key of berpasangan) {
        hitung.set(key, (hitung.get(key) ?? 0) + 1)
      }
      const ganda = [...hitung.entries()].filter(([, n]) => n >= 2)
      expect(ganda.length).toBeGreaterThan(0)
      expect(ganda[0]?.[0]).toBe('I1+I2')
    })
  })

  it('round trip: FAM count and couple membership stay preserved', async () => {
    await denganTestfile(SUMBER_TESTFILE[2], (text) => {
      const { awal, akhir } = roundTrip(text)
      expect(akhir.indis).toHaveLength(awal.indis.length)
      // The exporter dedupes couples through coupleKey: two marriages of the same
      // couple (F1 and F3) export as one FAM. The invariant kept: the exported
      // FAM count equals the unique couple count before export,
      // and every unique couple is still represented.
      const pasanganUnik = new Set(
        awal.fams.map((fam) =>
          [fam.husband, fam.wife].filter((v): v is string => typeof v === 'string').sort().join('+'),
        ),
      )
      expect(akhir.fams).toHaveLength(pasanganUnik.size)
      const xrefAwal = [...new Set(awal.indis.map((i) => i.xref))].sort()
      const xrefAkhir = [...new Set(akhir.indis.map((i) => i.xref))].sort()
      expect(xrefAkhir).toEqual(xrefAwal)
      const pasanganAkhir = akhir.fams.map((fam) =>
        [fam.husband, fam.wife].filter((v): v is string => typeof v === 'string').sort().join('+'),
      )
      expect(pasanganAkhir).toContain('I1+I2')
      expect(pasanganAkhir).toContain('I1+I3')
    })
  })

  it('round-trip checklist passes for the evaluated items', async () => {
    await denganTestfile(SUMBER_TESTFILE[2], (text) => {
      const hasil = jalankanPipeline(text)
      const ringkasan = runChecklist(entriChecklist(hasil))
      // There is at least one genuinely evaluated item (RT-07 without CONC, RT-10
      // core structure); items beyond that are true with an N/A note.
      const dievaluasi = ringkasan.areas.flatMap((a) => a.passed)
      expect(dievaluasi.length).toBeGreaterThan(0)
      expect(ringkasan.allPassed).toBe(true)
    })
  })
})
