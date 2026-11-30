// Test citationApply (v155-ii): fake in-memory adapter with no real DB.
// Cases: happy path per eventKind, unknown/no-xref skips, idempotent Source,
// never-throws adapter errors, regression of the old behaviour (no io
// provided), and phase order: members, then relations, then citations.

import { describe, expect, it } from 'vitest'
import { applyImportPlan } from './applyImportPlan'
import type { ImportApplyIO } from './applyImportPlan'
import type { ImportPlan, PlannedMember } from './importPlan'
import { applyCitationPlan } from './citationApply'
import type { CitationApplyIO, EventCitationLinkSpec } from './citationApply'
import type { CitationPlanEntry } from './citationPlan'

/** Minimal plan member; optional fields left empty. */
function member(xref: string | undefined, name: string | undefined): PlannedMember {
  return {
    xref,
    name,
    gender: 'other',
    birthDate: undefined,
    birthPlace: undefined,
    deathDate: undefined,
    deathPlace: undefined,
  }
}

/** Plan with the required arrays; skipped is unused at the apply level. */
function plan(
  members: PlannedMember[],
  relationships: ImportPlan['relationships'] = [],
): ImportPlan {
  return { members, relationships, skipped: [] }
}

/** Minimal citation plan entry with optional values made explicit. */
function entry(partial: Partial<CitationPlanEntry> & {
  eventKind: CitationPlanEntry['eventKind']
  sourcePointer: string
}): CitationPlanEntry {
  return {
    memberId: undefined,
    relationId: undefined,
    page: undefined,
    quay: undefined,
    note: undefined,
    ...partial,
  }
}

/** Resolver over a simple map; the shape of the next wiring phase. */
const memberMap = new Map([
  ['@I1@', 'db-m1'],
  ['@I2@', 'db-m2'],
  ['@I3@', 'db-m3'],
])
const famMap = new Map<string, [string, string]>([
  ['@F1@', ['db-m1', 'db-m2']],
])

const resolvers = {
  resolveMember: (xref: string) => memberMap.get(xref),
  resolveRelation: (xref: string) => famMap.get(xref),
}

interface SourceCall { treeId: string; pointer: string }
interface CitationCall {
  treeId: string
  spec: {
    sourceId: string
    sourcePointer: string
    page: string | undefined
    quay: string | undefined
    note: string | undefined
    eventType: 'BIRTH' | 'DEATH' | 'MARRIAGE' | 'DIVORCE'
    memberId: string
    partnerMemberId: string | undefined
  }
}

/** One upsertEventCitationLink call recorded by the fake adapter. */
interface EventLinkCall {
  treeId: string
  spec: EventCitationLinkSpec
}

interface FakeCiteIO {
  io: CitationApplyIO | undefined
  /** Combined phase log: 'source:@S1@:src-1' then 'citation:@S1@:BIRTH:db-m1:cit-1'. */
  log: string[]
  sourceCalls: SourceCall[]
  citationCalls: CitationCall[]
  /** v381 AC2: one join link call per LifeEventCitation, in call order. */
  linkCalls: EventLinkCall[]
}

/**
 * Fake adapter: Source id 'src-N', Citation id 'cit-N'. Failures are triggered
 * through the source pointer list or the citation pointer+eventType list.
 */
function makeFakeCiteIO(opts: {
  failSourcePointers?: string[]
  failCitationPointers?: string[]
  treeId?: string
} = {}): FakeCiteIO {
  const log: string[] = []
  const sourceCalls: SourceCall[] = []
  const citationCalls: CitationCall[] = []
  const linkCalls: FakeCiteIO['linkCalls'] = []
  let seq = 0
  const io: CitationApplyIO = {
    treeId: opts.treeId ?? 'tree-1',
    async upsertSource(treeId, pointer) {
      sourceCalls.push({ treeId, pointer })
      if (opts.failSourcePointers?.includes(pointer)) {
        throw new Error(`boom-source:${pointer}`)
      }
      const id = `src-${++seq}`
      log.push(`source:${pointer}:${id}`)
      return id
    },
    async upsertCitation(treeId, spec) {
      citationCalls.push({ treeId, spec })
      if (opts.failCitationPointers?.includes(spec.sourcePointer)) {
        throw new Error(`boom-citation:${spec.sourcePointer}`)
      }
      const id = `cit-${++seq}`
      log.push(
        `citation:${spec.sourcePointer}:${spec.eventType}:${spec.memberId}${spec.partnerMemberId ? `+${spec.partnerMemberId}` : ''}:${id}`,
      )
      return id
    },
    async upsertEventCitationLink(treeId, spec) {
      linkCalls.push({ treeId, spec })
      log.push(`link:${spec.eventType}:${spec.memberId}:${spec.citationId}:ord${spec.order}`)
    },
  }
  return { io, log, sourceCalls, citationCalls, linkCalls }
}

describe('applyCitationPlan', () => {
  it('happy BIRT: source created, citation bound to a single member', async () => {
    const fake = makeFakeCiteIO()
    const report = await applyCitationPlan(
      [entry({ memberId: '@I1@', eventKind: 'BIRT', sourcePointer: '@S1@', page: 'p. 12', quay: '3', note: 'catatan' })],
      resolvers.resolveMember,
      resolvers.resolveRelation,
      fake.io,
    )
    expect(report.createdSources).toEqual([{ pointer: '@S1@', id: 'src-1' }])
    expect(report.createdCitations).toEqual([
      { xref: '@I1@', eventKind: 'BIRT', sourcePointer: '@S1@', citationId: 'cit-2' },
    ])
    expect(fake.citationCalls).toHaveLength(1)
    const spec = fake.citationCalls[0].spec
    expect(spec).toMatchObject({
      sourceId: 'src-1',
      eventType: 'BIRTH',
      memberId: 'db-m1',
      partnerMemberId: undefined,
      page: 'p. 12',
      quay: '3',
      note: 'catatan',
    })
    expect(report.skippedCitations).toEqual([])
    expect(report.failedSources).toEqual([])
    expect(report.failedCitations).toEqual([])
  })

  it('happy DEAT: eventType DEATH, single member', async () => {
    const fake = makeFakeCiteIO()
    const report = await applyCitationPlan(
      [entry({ memberId: '@I2@', eventKind: 'DEAT', sourcePointer: '@S2@' })],
      resolvers.resolveMember,
      resolvers.resolveRelation,
      fake.io,
    )
    expect(report.createdCitations[0].citationId).toBe('cit-2')
    expect(fake.citationCalls[0].spec).toMatchObject({
      eventType: 'DEATH',
      memberId: 'db-m2',
      partnerMemberId: undefined,
    })
  })

  it('happy MARR: partnerMemberId is filled from the FAM resolver', async () => {
    const fake = makeFakeCiteIO()
    const report = await applyCitationPlan(
      [entry({ relationId: '@F1@', eventKind: 'MARR', sourcePointer: '@S3@' })],
      resolvers.resolveMember,
      resolvers.resolveRelation,
      fake.io,
    )
    expect(fake.citationCalls[0].spec).toMatchObject({
      eventType: 'MARRIAGE',
      memberId: 'db-m1',
      partnerMemberId: 'db-m2',
    })
    expect(report.createdCitations[0].xref).toBe('@F1@')
  })

  it('happy DIV: eventType DIVORCE with a partner', async () => {
    const fake = makeFakeCiteIO()
    await applyCitationPlan(
      [entry({ relationId: '@F1@', eventKind: 'DIV', sourcePointer: '@S4@' })],
      resolvers.resolveMember,
      resolvers.resolveRelation,
      fake.io,
    )
    expect(fake.citationCalls[0].spec).toMatchObject({
      eventType: 'DIVORCE',
      memberId: 'db-m1',
      partnerMemberId: 'db-m2',
    })
  })

  it('skip unknown member xref (BIRT), reason unknown-xref, adapter not called', async () => {
    const fake = makeFakeCiteIO()
    const report = await applyCitationPlan(
      [entry({ memberId: '@I9@', eventKind: 'BIRT', sourcePointer: '@S1@' })],
      resolvers.resolveMember,
      resolvers.resolveRelation,
      fake.io,
    )
    expect(report.skippedCitations).toEqual([
      { xref: '@I9@', eventKind: 'BIRT', sourcePointer: '@S1@', reason: 'unknown-xref' },
    ])
    expect(fake.sourceCalls).toHaveLength(0)
    expect(fake.citationCalls).toHaveLength(0)
  })

  it('skip unknown FAM xref (MARR), without throwing', async () => {
    const fake = makeFakeCiteIO()
    const report = await applyCitationPlan(
      [entry({ relationId: '@F9@', eventKind: 'MARR', sourcePointer: '@S1@' })],
      resolvers.resolveMember,
      resolvers.resolveRelation,
      fake.io,
    )
    expect(report.skippedCitations).toEqual([
      { xref: '@F9@', eventKind: 'MARR', sourcePointer: '@S1@', reason: 'unknown-xref' },
    ])
    expect(fake.citationCalls).toHaveLength(0)
  })

  it('skip an entry without any xref, reason no-xref', async () => {
    const fake = makeFakeCiteIO()
    const report = await applyCitationPlan(
      [entry({ eventKind: 'BIRT', sourcePointer: '@S1@' })],
      resolvers.resolveMember,
      resolvers.resolveRelation,
      fake.io,
    )
    expect(report.skippedCitations).toEqual([
      { xref: undefined, eventKind: 'BIRT', sourcePointer: '@S1@', reason: 'no-xref' },
    ])
    expect(fake.citationCalls).toHaveLength(0)
  })

  it('idempotent Source: same pointer in two entries, upsertSource once, two citations', async () => {
    const fake = makeFakeCiteIO()
    const report = await applyCitationPlan(
      [
        entry({ memberId: '@I1@', eventKind: 'BIRT', sourcePointer: '@S1@', page: 'p. 1' }),
        entry({ memberId: '@I2@', eventKind: 'DEAT', sourcePointer: '@S1@', page: 'p. 2' }),
      ],
      resolvers.resolveMember,
      resolvers.resolveRelation,
      fake.io,
    )
    expect(fake.sourceCalls).toHaveLength(1)
    expect(report.createdSources).toEqual([{ pointer: '@S1@', id: 'src-1' }])
    expect(report.createdCitations).toHaveLength(2)
    expect(fake.citationCalls[0].spec.sourceId).toBe('src-1')
    expect(fake.citationCalls[1].spec.sourceId).toBe('src-1')
  })

  it('never throws: upsertSource error recorded, entry continues, no throw', async () => {
    const fake = makeFakeCiteIO({ failSourcePointers: ['@SBAD@'] })
    const report = await applyCitationPlan(
      [
        entry({ memberId: '@I1@', eventKind: 'BIRT', sourcePointer: '@SBAD@' }),
        entry({ memberId: '@I2@', eventKind: 'DEAT', sourcePointer: '@SOK@' }),
      ],
      resolvers.resolveMember,
      resolvers.resolveRelation,
      fake.io,
    )
    expect(report.failedSources).toEqual([
      { pointer: '@SBAD@', error: 'boom-source:@SBAD@' },
    ])
    expect(report.createdCitations.map((c) => c.sourcePointer)).toEqual(['@SOK@'])
    // The first entry leaves no citation behind; the second entry succeeds.
    expect(report.skippedCitations).toEqual([])
  })

  it('never throws: upsertCitation error is recorded, the entry continues', async () => {
    const fake = makeFakeCiteIO({ failCitationPointers: ['@SBAD@'] })
    const report = await applyCitationPlan(
      [
        entry({ memberId: '@I1@', eventKind: 'BIRT', sourcePointer: '@SBAD@' }),
        entry({ memberId: '@I2@', eventKind: 'DEAT', sourcePointer: '@SOK@' }),
      ],
      resolvers.resolveMember,
      resolvers.resolveRelation,
      fake.io,
    )
    expect(report.failedCitations).toEqual([
      {
        sourcePointer: '@SBAD@',
        eventType: 'BIRTH',
        memberId: 'db-m1',
        error: 'boom-citation:@SBAD@',
      },
    ])
    expect(report.createdCitations.map((c) => c.sourcePointer)).toEqual(['@SOK@'])
  })

  it('regression: citation io not provided, honest empty report, old chain unchanged', async () => {
    // Old behaviour: applyImportPlan runs normally without citation io.
    const logMember: string[] = []
    const logRelation: string[] = []
    const planIo: ImportApplyIO = {
      treeId: 'tree-1',
      async createMember(input) {
        logMember.push(input.name ?? '')
        return `m-${input.name}`
      },
      async createRelation() {
        logRelation.push('rel')
      },
    }
    const applyReport = await applyImportPlan(
      plan([member('@I1@', 'A'), member('@I2@', 'B')], [
        { memberXref: '@I1@', relatedXref: '@I2@', type: 'spouse' },
      ]),
      planIo,
    )
    expect(applyReport.createdMembers).toHaveLength(2)
    expect(applyReport.createdRelations).toBe(1)

    const report = await applyCitationPlan(
      [entry({ memberId: '@I1@', eventKind: 'BIRT', sourcePointer: '@S1@' })],
      resolvers.resolveMember,
      resolvers.resolveRelation,
      undefined,
    )
    expect(report).toEqual({
      createdSources: [],
      createdCitations: [],
      skippedCitations: [],
      failedSources: [],
      failedCitations: [],
      linkedEventCitations: 0,
      failedEventCitationLinks: [],
    })
  })

  it('phase order: members first, then relations, then citations (combined log)', async () => {
    const log: string[] = []
    const mem = new Map<string, string>()
    const fam = new Map<string, [string, string]>()

    const planIo: ImportApplyIO = {
      treeId: 'tree-1',
      async createMember(input) {
        const id = `m-${input.name}`
        log.push(`member:${id}`)
        return id
      },
      async createRelation(_treeId, memberId, relatedId, type) {
        log.push(`relation:${memberId}->${relatedId}:${type}`)
        if (!fam.has('@F1@')) fam.set('@F1@', [memberId, relatedId])
      },
    }
    const applyReport = await applyImportPlan(
      plan(
        [member('@I1@', 'A'), member('@I2@', 'B')],
        [{ memberXref: '@I1@', relatedXref: '@I2@', type: 'spouse' }],
      ),
      planIo,
    )
    for (const cm of applyReport.createdMembers) {
      if (cm.xref !== undefined) mem.set(cm.xref, cm.id)
    }

    const fake = makeFakeCiteIO()
    const entries = [
      entry({ relationId: '@F1@', eventKind: 'MARR', sourcePointer: '@S1@' }),
      entry({ memberId: '@I1@', eventKind: 'BIRT', sourcePointer: '@S1@' }),
    ]
    const report = await applyCitationPlan(
      entries,
      (xref) => mem.get(xref),
      (xref) => fam.get(xref),
      fake.io,
    )
    expect(applyReport.createdMembers).toHaveLength(2)
    expect(report.createdCitations).toHaveLength(2)
    // Source ids are idempotent across entries within one run.
    expect(fake.sourceCalls).toHaveLength(1)
    // The whole phase 1-2 log precedes the citation phase log.
    const combined = [...log, ...fake.log]
    const relationIdx = combined.findIndex((l) => l.startsWith('relation:'))
    const sourceIdx = combined.findIndex((l) => l.startsWith('source:'))
    const citationIdx = combined.findIndex((l) => l.startsWith('citation:'))
    expect(relationIdx).toBeGreaterThan(-1)
    expect(sourceIdx).toBeGreaterThan(relationIdx)
    expect(citationIdx).toBeGreaterThan(sourceIdx)
  })

  it('v381 AC2: one citation per event WITHOUT a join link (existing behaviour)', async () => {
    const fake = makeFakeCiteIO()
    const report = await applyCitationPlan(
      [entry({ memberId: '@I1@', eventKind: 'BIRT', sourcePointer: '@S1@' })],
      resolvers.resolveMember,
      resolvers.resolveRelation,
      fake.io,
    )
    expect(report.createdCitations).toHaveLength(1)
    expect(fake.linkCalls).toEqual([])
    expect(report.linkedEventCitations).toBe(0)
  })

  it('v381 AC2: BIRT with two SOUR, join LifeEventCitation order 0 and 1', async () => {
    const fake = makeFakeCiteIO()
    const report = await applyCitationPlan(
      [
        entry({ memberId: '@I1@', eventKind: 'BIRT', sourcePointer: '@S1@' }),
        entry({ memberId: '@I1@', eventKind: 'BIRT', sourcePointer: '@S2@', page: 'p. 7' }),
      ],
      resolvers.resolveMember,
      resolvers.resolveRelation,
      fake.io,
    )
    expect(report.createdCitations).toHaveLength(2)
    expect(report.linkedEventCitations).toBe(2)
    expect(report.failedEventCitationLinks).toEqual([])
    expect(fake.linkCalls).toHaveLength(2)
    expect(fake.linkCalls[0].spec).toEqual({
      eventType: 'BIRTH',
      memberId: 'db-m1',
      partnerMemberId: undefined,
      citationId: 'cit-2',
      order: 0,
    })
    expect(fake.linkCalls[1].spec).toEqual({
      eventType: 'BIRTH',
      memberId: 'db-m1',
      partnerMemberId: undefined,
      citationId: 'cit-4',
      order: 1,
    })
  })

  it('v381 AC2: MARR with two SOUR and a partner, event key idempotent', async () => {
    const fake = makeFakeCiteIO()
    const report = await applyCitationPlan(
      [
        entry({ relationId: '@F1@', eventKind: 'MARR', sourcePointer: '@S1@' }),
        entry({ relationId: '@F1@', eventKind: 'MARR', sourcePointer: '@S2@' }),
        // Citations of a different event (DIV) must not mix into the MARR aggregation.
        entry({ relationId: '@F1@', eventKind: 'DIV', sourcePointer: '@S3@' }),
      ],
      resolvers.resolveMember,
      resolvers.resolveRelation,
      fake.io,
    )
    expect(report.createdCitations).toHaveLength(3)
    // Only MARR is multi-citation; a single DIV is not linked.
    expect(report.linkedEventCitations).toBe(2)
    expect(fake.linkCalls.every((c) => c.spec.eventType === 'MARRIAGE')).toBe(true)
    expect(fake.linkCalls.every((c) => c.spec.partnerMemberId === 'db-m2')).toBe(true)
  })

  it('v381 AC2: join link failure is recorded, never throws', async () => {
    const log: string[] = []
    let seq = 0
    const io: CitationApplyIO = {
      treeId: 'tree-1',
      async upsertSource(_treeId, _pointer) {
        return `src-${++seq}`
      },
      async upsertCitation(_treeId, _spec) {
        return `cit-${++seq}`
      },
      async upsertEventCitationLink(_treeId, spec) {
        if (spec.order === 1) throw new Error('boom-link')
        log.push(`ok:${spec.order}`)
      },
    }
    const report = await applyCitationPlan(
      [
        entry({ memberId: '@I1@', eventKind: 'DEAT', sourcePointer: '@S1@' }),
        entry({ memberId: '@I1@', eventKind: 'DEAT', sourcePointer: '@S2@' }),
      ],
      resolvers.resolveMember,
      resolvers.resolveRelation,
      io,
    )
    expect(report.linkedEventCitations).toBe(1)
    expect(report.failedEventCitationLinks).toHaveLength(1)
    expect(report.failedEventCitationLinks[0]).toMatchObject({
      eventType: 'DEATH',
      memberId: 'db-m1',
      error: 'boom-link',
    })
    expect(log).toEqual(['ok:0'])
  })

  it('v381 AC2: io without upsertEventCitationLink still works without joins', async () => {
    const fake = makeFakeCiteIO()
    const legacyIo: CitationApplyIO = {
      treeId: fake.io!.treeId,
      upsertSource: fake.io!.upsertSource,
      upsertCitation: fake.io!.upsertCitation,
    }
    const report = await applyCitationPlan(
      [
        entry({ memberId: '@I1@', eventKind: 'BIRT', sourcePointer: '@S1@' }),
        entry({ memberId: '@I1@', eventKind: 'BIRT', sourcePointer: '@S2@' }),
      ],
      resolvers.resolveMember,
      resolvers.resolveRelation,
      legacyIo,
    )
    expect(report.createdCitations).toHaveLength(2)
    expect(report.linkedEventCitations).toBe(0)
    expect(report.failedEventCitationLinks).toEqual([])
  })
})
