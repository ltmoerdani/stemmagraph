// ASSO apply adapter wiring test (v466): createPrismaApplyAdapter writes
// the associations captured during import into the FamilyMember Json
// column through a fake in-memory TransactionClient, with no real
// database. The flow mirrors real usage: GEDCOM text is parsed by
// importIndividuals, planned by buildImportPlan, then applied by
// applyImportPlan with the io from the adapter. The captured values are
// compared intact and re-emitted through exportGedcom70 to prove both
// directions.
//
// Column semantics (schema FamilyMember.associations Json?, v405):
// NULL for INDI without a valid ASSO, verbatim ParsedAssociation array
// for INDI with ASSO+ROLE (xref null = @VOID@, case-sensitive role).

import { describe, expect, it } from 'vitest'
import { createPrismaApplyAdapter } from './applyAdapter'
import { applyImportPlan } from './applyImportPlan'
import type { ImportApplyReport } from './applyImportPlan'
import { buildImportPlan } from './importPlan'
import { importIndividuals } from './importIndividuals'
import { exportGedcom70 } from './exportGedcom70'
import { resolveAssoRole } from './assoRole'
import type { ParsedAssociation } from './assoRole'
import type { FamilyMemberRecord } from '../adapters/types'

/**
 * The transaction client type is derived from the production adapter
 * signature instead of being imported from generated/prisma/client (a
 * Prisma generated artifact, outside the tsconfig.app program and often
 * not yet present in a fresh checkout).
 */
type TransactionClient = Parameters<typeof createPrismaApplyAdapter>[0]

const HEAD = ['0 HEAD', '1 GEDC', '2 VERS 7.0']
const EXPORTED_AT = new Date('2026-11-26T00:00:00Z')

function gedcomOf(lines: string[]): string {
  return [...HEAD, ...lines].join('\n')
}

/** Member create data captured by the mock, as-is shape. */
interface CapturedMemberData {
  treeId: string
  associations: unknown
  [key: string]: unknown
}

/**
 * Fake TransactionClient: create member and relation only record the
 * arguments and return sequential ids; there is no real database.
 */
function makeFakeTx(
  captured: CapturedMemberData[],
  relations: Record<string, string>[],
): TransactionClient {
  return {
    familyMember: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        captured.push(data as CapturedMemberData)
        return { id: `mem-${captured.length}` }
      },
    },
    familyRelationship: {
      create: async ({ data }: { data: Record<string, string> }) => {
        relations.push(data)
        return { id: `rel-${relations.length}` }
      },
    },
  } as unknown as TransactionClient
}

/**
 * Runs the full import flow down to the Prisma adapter; returns the
 * captured data together with the applyImportPlan report.
 */
async function applyGedcom(gedcom: string): Promise<{
  captured: CapturedMemberData[]
  relations: Record<string, string>[]
  report: ImportApplyReport
}> {
  const captured: CapturedMemberData[] = []
  const relations: Record<string, string>[] = []
  const io = createPrismaApplyAdapter(makeFakeTx(captured, relations), 'tree-466')
  const plan = buildImportPlan(importIndividuals(gedcom), [])
  const report = await applyImportPlan(plan, io)
  return { captured, relations, report }
}

function makeMember(
  overrides: Partial<FamilyMemberRecord> = {},
): FamilyMemberRecord {
  return {
    id: 'm1',
    treeId: 'tree-1',
    name: 'Budi Santoso',
    birthDate: '1 JAN 1970',
    gender: 'male',
    isAlive: true,
    generation: 1,
    maritalStatus: 'single',
    ...overrides,
  }
}

describe('applyAdapter ASSO wiring (v466)', () => {
  it('successful apply writes associations intact into the create data', async () => {
    const gedcom = gedcomOf([
      '0 @I1@ INDI',
      '1 NAME A',
      '1 ASSO @I2@',
      '2 ROLE WITN',
      '1 ASSO @I3@',
      '2 ROLE FRIEND',
      '1 ASSO @I4@',
      '2 ROLE MULTIPLE',
      '3 PHRASE twin brother',
      '1 ASSO @VOID@',
      '2 ROLE OTHER',
      '3 PHRASE Mr Stockdale',
      '0 @I2@ INDI',
      '1 NAME B',
      '0 @I3@ INDI',
      '1 NAME C',
      '0 @I4@ INDI',
      '1 NAME D',
    ])
    const { captured, report } = await applyGedcom(gedcom)
    expect(report.failedMembers).toHaveLength(0)
    expect(captured).toHaveLength(4)
    expect(captured[0].treeId).toBe('tree-466')
    const expected: ParsedAssociation[] = [
      { xref: 'I2', role: 'WITN', roleResolved: resolveAssoRole('WITN') },
      { xref: 'I3', role: 'FRIEND', roleResolved: resolveAssoRole('FRIEND') },
      {
        xref: 'I4',
        role: 'MULTIPLE',
        roleResolved: resolveAssoRole('MULTIPLE'),
        phrase: 'twin brother',
      },
      {
        xref: null,
        role: 'OTHER',
        roleResolved: resolveAssoRole('OTHER'),
        phrase: 'Mr Stockdale',
      },
    ]
    expect(captured[0].associations).toEqual(expected)
  })

  it('ASSO VOID + PHRASE round-trips intact through the associations column', async () => {
    const gedcom = gedcomOf([
      '0 @I1@ INDI',
      '1 NAME A',
      '1 ASSO @VOID@',
      '2 ROLE OTHER',
      '3 PHRASE Mr Stockdale',
      '0 @I2@ INDI',
      '1 NAME B',
    ])
    const { captured } = await applyGedcom(gedcom)
    expect(captured[0].associations).toEqual([
      {
        xref: null,
        role: 'OTHER',
        roleResolved: resolveAssoRole('OTHER'),
        phrase: 'Mr Stockdale',
      },
    ])
    // The column value is re-emitted: VOID stays VOID, PHRASE stays
    // intact, then comes back in identically on re-import.
    const exported = exportGedcom70({
      members: [
        makeMember({
          id: 'm1',
          associations: captured[0].associations as unknown as Array<
            Record<string, never>
          >,
        }),
        makeMember({ id: 'm2', name: 'B' }),
      ],
      relationships: [],
      exportedAt: EXPORTED_AT,
    }).gedcom
    const lines = exported.split('\n')
    expect(lines).toContain('1 ASSO @VOID@')
    expect(lines).toContain('2 ROLE OTHER')
    expect(lines).toContain('3 PHRASE Mr Stockdale')
    const reparsed = importIndividuals(exported)
    // The exporter only prints an xref for records targeted by a pointer
    // (GEDCOM 7 xref cardinality {0:1}); neither record here is targeted,
    // so both end up without an xref. Document order is still preserved by
    // importIndividuals, so the first record is m1.
    expect(reparsed[0]?.associations).toEqual(
      captured[0].associations,
    )
  })

  it('record-level ASSO after an event is still recorded on the same INDI', async () => {
    const gedcom = gedcomOf([
      '0 @I1@ INDI',
      '1 NAME A',
      '1 BIRT',
      '2 DATE 1 JAN 1970',
      '1 ASSO @I2@',
      '2 ROLE WITN',
      '0 @I2@ INDI',
      '1 NAME B',
    ])
    const { captured } = await applyGedcom(gedcom)
    expect(captured[0].associations).toEqual([
      { xref: 'I2', role: 'WITN', roleResolved: resolveAssoRole('WITN') },
    ])
  })

  it('ASSO subordinate to an event is not lifted into the member associations column', async () => {
    const gedcom = gedcomOf([
      '0 @I1@ INDI',
      '1 NAME A',
      '1 BIRT',
      '2 DATE 1 JAN 1970',
      '2 ASSO @I2@',
      '3 ROLE WITN',
      '0 @I2@ INDI',
      '1 NAME B',
    ])
    const { captured } = await applyGedcom(gedcom)
    // Event-level ASSO does not belong to the record column: it stays on
    // the event, and the member associations column remains NULL
    // (undefined in the create data).
    expect(captured[0].associations).toBeUndefined()
  })

  it('ASSO + ROLE enum both ways: import then export is identical', async () => {
    const gedcom = gedcomOf([
      '0 @I1@ INDI',
      '1 NAME A',
      '1 ASSO @I2@',
      '2 ROLE WITN',
      '1 ASSO @I3@',
      '2 ROLE GODP',
      '0 @I2@ INDI',
      '1 NAME B',
      '0 @I3@ INDI',
      '1 NAME C',
    ])
    const { captured } = await applyGedcom(gedcom)
    const asso = captured[0].associations as ParsedAssociation[]
    expect(asso.map((a) => a.role)).toEqual(['WITN', 'GODP'])
    const exported = exportGedcom70({
      members: [
        makeMember({
          id: 'm1',
          associations: asso as unknown as Array<Record<string, never>>,
        }),
        makeMember({ id: 'm2', name: 'B' }),
        makeMember({ id: 'm3', name: 'C', gender: 'female' }),
      ],
      relationships: [],
      exportedAt: EXPORTED_AT,
    }).gedcom
    const lines = exported.split('\n')
    expect(lines.filter((l) => l === '1 ASSO @I2@')).toHaveLength(1)
    expect(lines.filter((l) => l === '1 ASSO @I3@')).toHaveLength(1)
    expect(lines).toContain('2 ROLE WITN')
    expect(lines).toContain('2 ROLE GODP')
    const reparsed = importIndividuals(exported)
    // I1 is not targeted by any pointer, so the exporter legitimately
    // omits @I1@ (GEDCOM 7 xref {0:1}); document order is preserved and
    // the first record stays m1.
    expect(reparsed[0]?.associations).toEqual(asso)
  })

  it('INDI without ASSO: associations stays NULL while ASSO-bearing INDI is still written', async () => {
    const gedcom = gedcomOf([
      '0 @I1@ INDI',
      '1 NAME A',
      '0 @I2@ INDI',
      '1 NAME B',
      '1 ASSO @I1@',
      '2 ROLE FRIEND',
    ])
    const { captured } = await applyGedcom(gedcom)
    expect(captured).toHaveLength(2)
    expect(captured[0].associations).toBeUndefined()
    expect(captured[1].associations).toEqual([
      { xref: 'I1', role: 'FRIEND', roleResolved: resolveAssoRole('FRIEND') },
    ])
  })
})

// BUG 2 & BUG 3: verbatim SEX and RESN must actually be written into the
// FamilyMember columns (sexGed, resnVerbatim), not a hardcoded NULL.
// Full flow: GEDCOM -> importIndividuals -> buildImportPlan ->
// applyImportPlan -> createPrismaApplyAdapter (fake in-memory tx).
describe('applyAdapter SEX + RESN verbatim wiring (BUG 2 & BUG 3)', () => {
  it('SEX U is passed through verbatim to the sexGed column, not null', async () => {
    const gedcom = gedcomOf(['0 @I1@ INDI', '1 NAME Anak /U/', '1 SEX U'])
    const { captured } = await applyGedcom(gedcom)
    expect(captured[0].sexGed).toBe('U')
  })

  it('SEX F is written verbatim', async () => {
    const gedcom = gedcomOf(['0 @I1@ INDI', '1 NAME Ibu', '1 SEX F'])
    const { captured } = await applyGedcom(gedcom)
    expect(captured[0].sexGed).toBe('F')
  })

  it('record without SEX writes sexGed null (not a string)', async () => {
    const gedcom = gedcomOf(['0 @I1@ INDI', '1 NAME Tanpa Sex'])
    const { captured } = await applyGedcom(gedcom)
    expect(captured[0].sexGed).toBeNull()
  })

  it('multi-valued RESN is written verbatim to the resnVerbatim column', async () => {
    const gedcom = gedcomOf([
      '0 @I1@ INDI',
      '1 NAME Rahasia',
      '1 RESN CONFIDENTIAL, LOCKED',
    ])
    const { captured } = await applyGedcom(gedcom)
    expect(captured[0].resnVerbatim).toBe('CONFIDENTIAL, LOCKED')
  })

  it('record without RESN writes resnVerbatim null', async () => {
    const gedcom = gedcomOf(['0 @I1@ INDI', '1 NAME Biasa'])
    const { captured } = await applyGedcom(gedcom)
    expect(captured[0].resnVerbatim).toBeNull()
  })
})
