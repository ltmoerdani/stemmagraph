// Test wiring buildFamilyGraph for GOAL v172-i STG T0D Phase 2.
//
// Focus: verify usage of the pure family-graph module on real
// scenarios (multi FAMS, multi FAMC, FAMC-only, double MARR, remarriage,
// deterministic order, official remarriage2.ged fixture).
//
// Case 7 uses the public gedcom.io testfile. The file is fetched only
// via fetch + GitHub mirror with BOM stripping; if the network fails at
// both sources the test is skipped with a clear message. The INDI-to-
// IndiInput mapping uses a regex over the GEDCOM text, without importing ../gedcom.

import { describe, expect, it } from 'vitest'
import { buildFamilyGraph, type IndiInput } from './family-graph'

const SUMBER_REMARRIAGE2 = {
  url: 'https://gedcom.io/testfiles/gedcom70/remarriage2.ged',
  mirror: 'https://raw.githubusercontent.com/FamilySearch/GEDCOM.io/master/testfiles/gedcom70/remarriage2.ged',
} as const

/** Fetch remarriage2.ged: primary URL first, mirror fallback on failure. */
async function ambilRemarriage2(): Promise<string> {
  let pesanGagal = ''
  for (const url of [SUMBER_REMARRIAGE2.url, SUMBER_REMARRIAGE2.mirror]) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) })
      if (res.status !== 200) {
        pesanGagal += `${url}: HTTP ${res.status}; `
        continue
      }
      return await res.text()
    } catch (err) {
      pesanGagal += `${url}: ${String(err)}; `
    }
  }
  throw new Error(`failed to fetch remarriage2.ged over the network from every source (${pesanGagal})`)
}

/** Strip the UTF-8 BOM when the first three bytes are EF BB BF. */
function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

/**
 * Map the FAMS/FAMC pointers per INDI from GEDCOM text via regex.
 * The result is used directly as IndiInput[] for buildFamilyGraph.
 */
function petakanIndi(teksGed: string): IndiInput[] {
  const bars = teksGed.split(/\r?\n/)
  const indis: IndiInput[] = []
  let indiAktif: IndiInput | undefined

  for (let idx = 0; idx < bars.length; idx += 1) {
    const bar = bars[idx]
    const buka = bar.match(/^0 @([^@]+)@ INDI\b/)
    if (buka) {
      indiAktif = { id: buka[1] }
      indis.push(indiAktif)
      continue
    }
    if (!indiAktif) continue
    // Another level-0 line closes the active INDI block.
    if (/^0 /.test(bar)) {
      indiAktif = undefined
      continue
    }
    const fams = bar.match(/^1 FAMS @([^@]+)@/)
    if (fams) {
      indiAktif.fams = [...(indiAktif.fams ?? []), fams[1]]
      continue
    }
    const famc = bar.match(/^1 FAMC @([^@]+)@/)
    if (famc) {
      const pointer: NonNullable<IndiInput['famc']>[number] = { fam: famc[1] }
      // PEDI and FAMC-STAT are level-2 lines directly under FAMC.
      const berikut = bars[idx + 1] ?? ''
      const pedi = berikut.match(/^2 PEDI (.+)$/)?.[1]
      const famcStat = berikut.match(/^2 FAMC-STAT (.+)$/)?.[1]
      if (pedi !== undefined) pointer.pedi = pedi.trim()
      if (famcStat !== undefined) pointer.famcStat = famcStat.trim()
      indiAktif.famc = [...(indiAktif.famc ?? []), pointer]
    }
  }
  return indis
}

describe('family-graph wiring (v172-i phase 2)', () => {
  it('case 1: one INDI with 3 FAMS yields 3 separate unions without overwrite', () => {
    const hasil = buildFamilyGraph([
      { id: 'I1', fams: [{ fam: 'F1', marr: '1900' }, { fam: 'F2' }, { fam: 'F3', marr: '1930' }] },
      { id: 'I2', fams: ['F1'] },
      { id: 'I3', fams: ['F2'] },
      { id: 'I4', fams: ['F3'] },
    ])

    expect(hasil.unions).toHaveLength(3)
    expect(hasil.unions.map((u) => u.fam)).toEqual(['F1', 'F2', 'F3'])
    expect(hasil.unions[0]).toMatchObject({ fam: 'F1', spouses: ['I1', 'I2'], marr: '1900' })
    expect(hasil.unions[1]).toMatchObject({ fam: 'F2', spouses: ['I1', 'I3'] })
    expect(hasil.unions[2]).toMatchObject({ fam: 'F3', spouses: ['I1', 'I4'], marr: '1930' })
    // the marr of F1 and F3 are not swapped between unions.
    expect(hasil.unions.filter((u) => u.marr === '1900')).toHaveLength(1)
    expect(hasil.unions.filter((u) => u.marr === '1930')).toHaveLength(1)
  })

  it('case 2: one INDI with 2 FAMC yields 2 parentEdges, pedi and famcStat verbatim', () => {
    const hasil = buildFamilyGraph([
      {
        id: 'I1',
        famc: [
          { fam: 'F1', pedi: 'birth', famcStat: 'challenge' },
          { fam: 'F2' },
        ],
      },
    ])

    expect(hasil.parentEdges).toHaveLength(2)
    expect(hasil.parentEdges[0]).toEqual({ child: 'I1', fam: 'F1', parents: [], pedi: 'birth', famcStat: 'challenge' })
    expect(hasil.parentEdges[1]).toEqual({ child: 'I1', fam: 'F2', parents: [] })
  })

  it('case 3: a FAM referenced only by FAMC still yields one union and edge, no phantom', () => {
    const hasil = buildFamilyGraph([
      { id: 'I1', famc: [{ fam: 'F9', pedi: 'birth' }] },
    ])

    expect(hasil.unions).toHaveLength(1)
    expect(hasil.unions[0]).toEqual({ fam: 'F9', spouses: [] })
    expect(hasil.parentEdges).toEqual([{ child: 'I1', fam: 'F9', parents: [], pedi: 'birth' }])
    expect(hasil.personIds).toEqual(['I1'])
  })

  it('case 4: two MARR on the same FAM, the first marr wins, still one union', () => {
    const hasil = buildFamilyGraph([
      { id: 'I1', fams: [{ fam: 'F1', marr: '1955-01-01' }] },
      { id: 'I2', fams: [{ fam: 'F1', marr: '1960-02-02' }] },
    ])

    expect(hasil.unions).toHaveLength(1)
    expect(hasil.unions[0]).toEqual({ fam: 'F1', spouses: ['I1', 'I2'], marr: '1955-01-01' })
  })

  it('case 5: the same couple remarries in F1 and F3, two unions with the same spouses', () => {
    const hasil = buildFamilyGraph([
      { id: 'I1', fams: ['F1', 'F3'] },
      { id: 'I2', fams: ['F1', 'F3'] },
    ])

    expect(hasil.unions).toHaveLength(2)
    expect(hasil.unions.map((u) => u.fam)).toEqual(['F1', 'F3'])
    expect(hasil.unions[0].spouses).toEqual(['I1', 'I2'])
    expect(hasil.unions[1].spouses).toEqual(['I1', 'I2'])
  })

  it('case 6: union order is deterministic following the first pointer', () => {
    const hasil = buildFamilyGraph([
      // FAM first appears via FAMC before any FAMS.
      { id: 'IA', famc: [{ fam: 'FC' }] },
      { id: 'IB', fams: ['FB'] },
      { id: 'IC', fams: ['FA'] },
      { id: 'ID', fams: ['FB'] },
    ])

    // First occurrence order: FC (IA famc), FB (IB), FA (IC).
    expect(hasil.unions.map((u) => u.fam)).toEqual(['FC', 'FB', 'FA'])
    expect(hasil.unions.map((u) => u.spouses)).toEqual([[], ['IB', 'ID'], ['IC']])
    expect(hasil.personIds).toEqual(['IA', 'IB', 'IC', 'ID'])
  })

  it('case 7: official remarriage2.ged fixture, I1 has two identical spouses in F1 and F3', async () => { // explicit 30s timeout: a network fetch under parallel load can exceed the default 5 seconds
    let teks: string
    try {
      teks = stripBom(await ambilRemarriage2())
    } catch (err) {
      teks = ''
      console.warn(`skip: ${String(err)}`)
      return
    }

    const indis = petakanIndi(teks)
    const byId = new Map(indis.map((i) => [i.id, i]))
    expect(byId.get('I1')?.fams).toEqual(['F1', 'F2', 'F3'])

    const hasil = buildFamilyGraph(indis)
    expect(hasil.unions.length).toBeGreaterThanOrEqual(2)

    const famsI1 = hasil.unions.filter((u) => byId.get('I1')?.fams?.includes(u.fam))
    expect(famsI1.length).toBeGreaterThanOrEqual(2)
    expect(famsI1.map((u) => u.fam)).toEqual(['F1', 'F2', 'F3'])

    const f1 = hasil.unions.find((u) => u.fam === 'F1')
    const f3 = hasil.unions.find((u) => u.fam === 'F3')
    expect(f1?.spouses).toEqual(['I1', 'I2'])
    expect(f3?.spouses).toEqual(['I1', 'I2'])
    expect(f1?.fam).not.toBe(f3?.fam)
    // I3 is only in F2, does not contaminate F1/F3.
    expect(f1?.spouses).not.toContain('I3')
    expect(f3?.spouses).not.toContain('I3')
  }, 30000)

  it('case 8: multiple children mixing FAMS and FAMC, unions are not duplicated', () => {
    const hasil = buildFamilyGraph([
      // F1: the parent couple, their children I3 and I4 (one FAMC-only).
      { id: 'I1', fams: [{ fam: 'F1', marr: '1970' }] },
      { id: 'I2', fams: [{ fam: 'F1', marr: '1970' }] },
      { id: 'I3', famc: [{ fam: 'F1', pedi: 'birth' }], fams: [{ fam: 'F2', marr: '1995' }] },
      { id: 'I4', famc: [{ fam: 'F1', famcStat: 'challenge' }], fams: ['F2'] },
    ])

    // Union: F1 (I1+I2, marr 1970), F2 (I3+I4).
    const fams = hasil.unions.map((u) => u.fam)
    expect(fams).toEqual(['F1', 'F2'])
    expect(new Set(fams).size).toBe(fams.length)
    expect(hasil.unions[0]).toEqual({ fam: 'F1', spouses: ['I1', 'I2'], marr: '1970' })
    expect(hasil.unions[1]).toEqual({ fam: 'F2', spouses: ['I3', 'I4'], marr: '1995' })

    // ParentEdge per child is correct, parents bidirectional to F1 spouses.
    expect(hasil.parentEdges).toHaveLength(2)
    expect(hasil.parentEdges[0]).toEqual({ child: 'I3', fam: 'F1', parents: ['I1', 'I2'], pedi: 'birth' })
    expect(hasil.parentEdges[1]).toEqual({ child: 'I4', fam: 'F1', parents: ['I1', 'I2'], famcStat: 'challenge' })
    // Every parent appears on both the child and parents side.
    expect(hasil.personIds).toEqual(['I1', 'I2', 'I3', 'I4'])
  })
})
