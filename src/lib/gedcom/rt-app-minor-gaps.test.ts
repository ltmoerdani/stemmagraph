// Application-level round-trip test of the official testfiles (STG v170-i).
//
// Exact copy-adapt of the rt-testfiles.validation.test.ts pattern: public
// gedcom.io testfiles downloaded during the test via fetch with a GitHub mirror fallback;
// failure of both network sources = skip (not fail). Focus on three groups
// of minor cases not yet covered: repeated FAMS (remarriage2), multiple FAMC
// on one INDI, and a FAM without HUSB/WIFE that only has CHIL.
//
// All round-trip cases: count and shape invariants preserved
// before and after export with a fixed exportedAt.

import { describe, expect, it } from 'vitest'
import { importIndividuals, type ImportedIndividual } from './importIndividuals'
import { importFamilies, type ImportedFamily } from './importFamilies'
import { exportGedcom70 } from './exportGedcom70'
import type { FamilyMemberRecord, MemberRelationship } from '../adapters/types'

const EXPORTED_AT_TETAP = new Date('2000-01-01T00:00:00.000Z')
const TREE_ID = 'testfile'

const SUMBER_TESTFILE = [
  {
    id: 'remarriage2',
    url: 'https://gedcom.io/testfiles/gedcom70/remarriage2.ged',
    mirror: 'https://raw.githubusercontent.com/FamilySearch/GEDCOM.io/master/testfiles/gedcom70/remarriage2.ged',
  },
  {
    id: 'minimal70',
    url: 'https://gedcom.io/testfiles/gedcom70/minimal70.ged',
    mirror: 'https://raw.githubusercontent.com/FamilySearch/GEDCOM.io/master/testfiles/gedcom70/minimal70.ged',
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

/** Parent couple key of one FAM: the two sorted parent ids joined with '+'. */
function kunciPasangan(fam: ImportedFamily): string {
  return [fam.husband, fam.wife]
    .filter((v): v is string => typeof v === 'string')
    .sort()
    .join('+')
}

/**
 * Builds MemberRelationship[] from the importFamilies result: every couple
 * HUSB/WIFE gets a two-way spouse relation, each CHIL gets a
 * child to every parent present in the FAM. A FAM without parents is skipped
 * for relations (children are covered via famcStat, not child relations).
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

function roundTrip(text: string): {
  awal: { indis: ImportedIndividual[]; fams: ImportedFamily[] }
  akhir: { indis: ImportedIndividual[]; fams: ImportedFamily[] }
} {
  const awal = { indis: importIndividuals(text), fams: importFamilies(text) }
  const exported = exportGedcom70({
    members: bentukMembers(awal.indis),
    relationships: bentukRelationships(awal.fams),
    exportedAt: EXPORTED_AT_TETAP,
  })
  const akhir = { indis: importIndividuals(exported.gedcom), fams: importFamilies(exported.gedcom) }
  return { awal, akhir }
}

describe('official GEDCOM 7 testfile, application level: remarriage2 (repeated FAMS)', () => {
  it('two FAMs with the same couple are read as two FAM entries (INDI-FAMS cardinality 0:M)', async () => {
    await denganTestfile(SUMBER_TESTFILE[0], (text) => {
      const fams = importFamilies(text)
      expect(fams.length).toBeGreaterThanOrEqual(2)
      const hitung = new Map<string, number>()
      for (const fam of fams) {
        const key = kunciPasangan(fam)
        hitung.set(key, (hitung.get(key) ?? 0) + 1)
      }
      const ganda = [...hitung.entries()].filter(([, n]) => n >= 2)
      expect(ganda.length).toBeGreaterThan(0)
    })
  })

  it('round-trip: INDI xrefs stay complete after exporting two marriages', async () => {
    await denganTestfile(SUMBER_TESTFILE[0], (text) => {
      const { awal, akhir } = roundTrip(text)
      const xrefAwal = [...new Set(awal.indis.map((i) => i.xref))].sort()
      const xrefAkhir = [...new Set(akhir.indis.map((i) => i.xref))].sort()
      expect(xrefAkhir).toEqual(xrefAwal)
      expect(xrefAwal.length).toBeGreaterThan(0)
    })
  })

  it('round trip: every unique couple is still represented by one FAM', async () => {
    await denganTestfile(SUMBER_TESTFILE[0], (text) => {
      const { awal, akhir } = roundTrip(text)
      const pasanganUnik = [...new Set(awal.fams.map(kunciPasangan))].sort()
      const pasanganAkhir = [...new Set(akhir.fams.map(kunciPasangan))].sort()
      expect(pasanganAkhir).toEqual(pasanganUnik)
      expect(pasanganUnik.length).toBeGreaterThan(0)
    })
  })

  it('round trip: characterized couple dedupe, every unique couple still has a two-way spouse relation', async () => {
    await denganTestfile(SUMBER_TESTFILE[0], (text) => {
      const { awal, akhir } = roundTrip(text)
      // Current model contract: the same couple in many FAMs is deduped into
      // a single spouse relation (documented gap, the motivation for v171 phase i).
      // The invariant that must hold: every unique couple is still represented
      // by a two-way spouse relation after the round trip.
      const pasanganAwal = [...new Set(awal.fams.map(kunciPasangan))]
      const relAkhir = bentukRelationships(akhir.fams)
      for (const key of pasanganAwal) {
        const [a, b] = key.split('+')
        const maju = relAkhir.some((r) => r.type === 'spouse' && r.memberId === a && r.relatedId === b)
        const mundur = relAkhir.some((r) => r.type === 'spouse' && r.memberId === b && r.relatedId === a)
        expect(maju).toBe(true)
        expect(mundur).toBe(true)
      }
    })
  })
})

describe('official GEDCOM 7 testfile, application level: double FAMC on one INDI', () => {
  // GEDCOM 7: INDI-FAMC cardinality 0:M, one INDI may point to
  // two FAMs (e.g. adoption then biological family). famcStat must hold one
  // entry per pointer-bearing FAMC, in document order.
  function gedFamcGanda(): string {
    return [
      '0 HEAD',
      '1 GEDC',
      '2 VERS 7.0',
      '0 @I1@ INDI',
      '1 NAME Anak /Tes/',
      '1 SEX M',
      '1 FAMC @F1@',
      '2 STAT CHALLENGED',
      '1 FAMC @F2@',
      '0 @I2@ INDI',
      '1 NAME Ayah /Tes/',
      '1 SEX M',
      '0 @I3@ INDI',
      '1 NAME Ibu /Tes/',
      '1 SEX F',
      '0 @I4@ INDI',
      '1 NAME Ayah Angkat /Tes/',
      '1 SEX M',
      '0 @I5@ INDI',
      '1 NAME Ibu Angkat /Tes/',
      '1 SEX F',
      '0 @F1@ FAM',
      '1 HUSB @I2@',
      '1 WIFE @I3@',
      '1 CHIL @I1@',
      '0 @F2@ FAM',
      '1 HUSB @I4@',
      '1 WIFE @I5@',
      '1 CHIL @I1@',
      '0 TRLR',
      '',
    ].join('\n')
  }

  it('two FAMC pointers are read as two famcStat entries in document order', () => {
    const indis = importIndividuals(gedFamcGanda())
    expect(indis).toHaveLength(5)
    expect(indis[0]!.famcStat).toHaveLength(2)
    expect(indis[0]!.famcStat?.[0]?.fam).toBe('F1')
    expect(indis[0]!.famcStat?.[1]?.fam).toBe('F2')
    expect(indis[0]!.famcStat?.[0]?.stat.value).toBe('CHALLENGED')
    expect(indis[0]!.famcStat?.[1]?.stat.value).toBeUndefined()
  })

  it('round-trip: double FAMC is preserved through CHIL on two FAMs', () => {
    const text = gedFamcGanda()
    const { awal, akhir } = roundTrip(text)
    expect(awal.fams).toHaveLength(2)
    expect(akhir.fams).toHaveLength(2)
    for (const fam of akhir.fams) {
      expect(fam.children).toContain('I1')
    }
  })

  it('round-trip: xrefs of five INDIs stay complete', () => {
    const { awal, akhir } = roundTrip(gedFamcGanda())
    const xrefAwal = [...new Set(awal.indis.map((i) => i.xref))].sort()
    const xrefAkhir = [...new Set(akhir.indis.map((i) => i.xref))].sort()
    expect(xrefAwal).toEqual(['I1', 'I2', 'I3', 'I4', 'I5'])
    expect(xrefAkhir).toEqual(xrefAwal)
  })
})

describe('official GEDCOM 7 testfile, application level: FAM without HUSB/WIFE only CHIL', () => {
  function gedFamAnakSaja(): string {
    return [
      '0 HEAD',
      '1 GEDC',
      '2 VERS 7.0',
      '0 @I1@ INDI',
      '1 NAME Anak /Sendiri/',
      '1 SEX F',
      '0 @F1@ FAM',
      '1 CHIL @I1@',
      '0 TRLR',
      '',
    ].join('\n')
  }

  it('a FAM without parents is read: children filled, husband wife undefined', () => {
    const fams = importFamilies(gedFamAnakSaja())
    expect(fams).toHaveLength(1)
    expect(fams[0]!.children).toEqual(['I1'])
    expect(fams[0]!.husband).toBeUndefined()
    expect(fams[0]!.wife).toBeUndefined()
  })

  it('no child relations for a FAM without parents (a child is not a relation to itself)', () => {
    const fams = importFamilies(gedFamAnakSaja())
    const rel = bentukRelationships(fams)
    expect(rel.filter((r) => r.type === 'child')).toHaveLength(0)
    expect(rel.filter((r) => r.type === 'spouse')).toHaveLength(0)
  })

  it('round trip: characterized FAM without parents, INDI still exported, FAM not rebuilt', () => {
    const text = gedFamAnakSaja()
    const { awal, akhir } = roundTrip(text)
    expect(awal.fams).toHaveLength(1)
    // Documented model limitation (exportGedcom70): a child relation
    // requires recorded parents, so a CHIL-only FAM has no path
    // to reconstruction. This gap is recorded honestly as a characterization.
    expect(akhir.fams).toHaveLength(0)
    // What must hold: the child INDI is still exported, not lost.
    expect(akhir.indis).toHaveLength(1)
  })

  it('round trip: characterized isolated INDI without parents still exists as one', () => {
    const { awal, akhir } = roundTrip(gedFamAnakSaja())
    expect(awal.indis.map((i) => i.xref)).toEqual(['I1'])
    // The vendor serializer only prints an xref for records referenced by a pointer
    // (documented in exportGedcom70), so an isolated INDI is imported
    // again with a fallback xref, so the INDI count stays one.
    expect(akhir.indis).toHaveLength(1)
  })
})

describe('official GEDCOM 7 testfile, application level: minimal70 empty structure', () => {
  it('minimal70 still round-trips safely without INDI and FAM', async () => {
    await denganTestfile(SUMBER_TESTFILE[1], (text) => {
      const { awal, akhir } = roundTrip(text)
      expect(awal.indis).toHaveLength(0)
      expect(awal.fams).toHaveLength(0)
      expect(akhir.indis).toHaveLength(0)
      expect(akhir.fams).toHaveLength(0)
    })
  })
})
