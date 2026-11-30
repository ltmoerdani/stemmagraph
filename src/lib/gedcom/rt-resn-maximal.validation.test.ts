// End-to-end multi-value RESN validation test over the official GEDCOM 7 testfile
// maximal70.ged (STG v132-i).
//
// Data source: public gedcom.io testfiles (maximal70), downloaded during the test
// via fetch with a GitHub mirror fallback, the same pattern as
// rt-testfiles.validation.test.ts. Network failure on both sources
// triggers a skip with a clear message; the test does not fail because of the network.
// An assertion failure still fails.
//
// What is proven: a doubled RESN on FAM @F1@ and INDI @I1@
// ('CONFIDENTIAL, LOCKED') passes verbatim out of the import parser, then maps
// to privacyStatus 'private' through applyResnToPrivacyStatus all the way to
// the buildImportPlan result. A nil RESN does not throw and ends up with no
// status on the import plan.

import { describe, expect, it } from 'vitest'
import { importIndividuals } from './importIndividuals'
import { importFamilies } from './importFamilies'
import { buildImportPlan } from './importPlan'
import { applyResnToPrivacyStatus } from './resn-import'

const SUMBER_MAXIMAL = {
  id: 'maximal70',
  url: 'https://gedcom.io/testfiles/gedcom70/maximal70.ged',
  mirror: 'https://raw.githubusercontent.com/FamilySearch/GEDCOM.io/master/testfiles/gedcom70/maximal70.ged',
} as const

/** Fetches the testfile: primary URL first, then a mirror fallback on failure. */
async function ambilTestfile(): Promise<string> {
  let pesanGagal = ''
  for (const url of [SUMBER_MAXIMAL.url, SUMBER_MAXIMAL.mirror]) {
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
  throw new Error(`network failure fetching ${SUMBER_MAXIMAL.id} from all sources (${pesanGagal})`)
}

/** Strips the UTF-8 BOM when the first three bytes are EF BB BF. */
function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

// One download is shared by all cases: the fixture is hundreds of lines, and
// repeated fetches only slow things down without adding coverage.
let teksFixture: Promise<string> | undefined
function ambilMaximal70(): Promise<string> {
  teksFixture ??= ambilTestfile().then(stripBom)
  return teksFixture
}

/** Runs the test when the fixture was fetched successfully; otherwise skips with a message. */
async function denganFixture(uji: (text: string) => void): Promise<void> {
  let text: string
  try {
    text = await ambilMaximal70()
  } catch (err) {
    const pesan = err instanceof Error ? err.message : String(err)
    console.warn(`[skip] ${SUMBER_MAXIMAL.id}: ${pesan}`)
    return
  }
  uji(text)
}

describe('official GEDCOM 7 testfile: maximal70 multi-value RESN', () => {
  it('FAM @F1@ parses with verbatim RESN CONFIDENTIAL, LOCKED', async () => {
    await denganFixture((text) => {
      const fams = importFamilies(text)
      const f1 = fams.find((fam) => fam.xref === 'F1')
      expect(f1).toBeDefined()
      expect(f1?.resn).toBe('CONFIDENTIAL, LOCKED')
    })
  })

  it('INDI @I1@ parses with verbatim RESN CONFIDENTIAL, LOCKED', async () => {
    await denganFixture((text) => {
      const indis = importIndividuals(text)
      const i1 = indis.find((indi) => indi.xref === 'I1')
      expect(i1).toBeDefined()
      expect(i1?.resn).toBe('CONFIDENTIAL, LOCKED')
    })
  })

  it('applyResnToPrivacyStatus recognizes the multi-value CONFIDENTIAL, LOCKED', () => {
    expect(applyResnToPrivacyStatus('CONFIDENTIAL, LOCKED')).toBe('private')
  })

  it('applyResnToPrivacyStatus recognizes a single PRIVACY value', () => {
    expect(applyResnToPrivacyStatus('PRIVACY')).toBe('private')
  })

  it('buildImportPlan gives I1 privacyStatus private', async () => {
    await denganFixture((text) => {
      const indis = importIndividuals(text)
      const fams = importFamilies(text)
      const plan = buildImportPlan(indis, fams)
      const i1 = plan.members.find((member) => member.xref === 'I1')
      expect(i1).toBeDefined()
      expect(i1?.privacyStatus).toBe('private')
    })
  })

  it('a nil RESN does not throw and yields no status', async () => {
    await denganFixture((text) => {
      expect(() => applyResnToPrivacyStatus(null)).not.toThrow()
      expect(applyResnToPrivacyStatus(null)).toBeNull()
      expect(applyResnToPrivacyStatus(undefined)).toBeNull()
      expect(applyResnToPrivacyStatus('')).toBeNull()
      // On the import plan, a null result maps to undefined: a member
      // without RESN has no privacyStatus, no fabricated value.
      const indis = importIndividuals(text)
      const tanpaResn = indis.find((indi) => indi.resn === undefined)
      if (tanpaResn === undefined) throw new Error('the fixture has no INDI without RESN')
      const plan = buildImportPlan([tanpaResn], [])
      const member = plan.members.find((m) => m.xref === tanpaResn.xref)
      expect(member).toBeDefined()
      expect(member?.privacyStatus).toBeUndefined()
    })
  })
})
