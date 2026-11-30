// Test v139-ii: resolveInitialPrivacyStatus wiring enters the import
// pipeline through memberInput. The living safe default (livingSuggested
// true without RESN) is promoted to private; an explicit privacyStatus
// value still wins; with no signal it stays undefined, without fabrication.

import { describe, expect, it } from 'vitest'
import { applyImportPlan } from './applyImportPlan'
import type { CreateMemberInput, ImportApplyIO } from './applyImportPlan'
import type { ImportPlan, PlannedMember } from './importPlan'

function member(
  xref: string | undefined,
  fields: {
    privacyStatus?: 'shared' | 'private'
    livingSuggested?: boolean
    deathDate?: PlannedMember['deathDate']
  } = {},
): PlannedMember {
  return {
    xref,
    name: `Nama ${xref ?? 'anon'}`,
    gender: 'other',
    birthDate: undefined,
    birthPlace: undefined,
    deathDate: fields.deathDate,
    deathPlace: undefined,
    livingSuggested: fields.livingSuggested,
    privacyStatus: fields.privacyStatus,
  }
}

function makeIO(): { io: ImportApplyIO; inputs: CreateMemberInput[] } {
  const inputs: CreateMemberInput[] = []
  const io: ImportApplyIO = {
    treeId: 'tree-1',
    createMember: (input) => {
      inputs.push(input)
      return Promise.resolve(`id-${inputs.length}`)
    },
    createRelation: () => Promise.resolve(),
  }
  return { io, inputs }
}

function planOf(members: PlannedMember[]): ImportPlan {
  return { members, relationships: [], skipped: [] }
}

describe('v139-ii: living safe default enters the import pipeline', () => {
  it('case 1: livingSuggested true without privacyStatus, createMember receives private', async () => {
    const { io, inputs } = makeIO()
    await applyImportPlan(planOf([member('I1', { livingSuggested: true })]), io)
    expect(inputs[0]?.privacyStatus).toBe('private')
  })

  it('case 2: deathDate plus livingSuggested false, createMember receives undefined', async () => {
    const { io, inputs } = makeIO()
    await applyImportPlan(
      planOf([
        member('I1', {
          livingSuggested: false,
          deathDate: { dateKind: 'EXACT', originalDateString: '1900', year: 1900 },
        }),
      ]),
      io,
    )
    expect(inputs[0]?.privacyStatus).toBeUndefined()
  })

  it('case 3: explicit privacyStatus shared plus livingSuggested true, stays shared', async () => {
    const { io, inputs } = makeIO()
    await applyImportPlan(
      planOf([member('I1', { privacyStatus: 'shared', livingSuggested: true })]),
      io,
    )
    expect(inputs[0]?.privacyStatus).toBe('shared')
  })

  it('case 4: explicit privacyStatus private plus livingSuggested false, stays private', async () => {
    const { io, inputs } = makeIO()
    await applyImportPlan(
      planOf([member('I1', { privacyStatus: 'private', livingSuggested: false })]),
      io,
    )
    expect(inputs[0]?.privacyStatus).toBe('private')
  })

  it('case 5: member without any signal stays undefined', async () => {
    const { io, inputs } = makeIO()
    await applyImportPlan(planOf([member('I1')]), io)
    expect(inputs[0]?.privacyStatus).toBeUndefined()
  })

  it('case 6: mixed batch of 3 members, each result is correct', async () => {
    const { io, inputs } = makeIO()
    await applyImportPlan(
      planOf([
        member('I1', { livingSuggested: true }),
        member('I2', { privacyStatus: 'shared', livingSuggested: true }),
        member('I3', { livingSuggested: false }),
      ]),
      io,
    )
    expect(inputs[0]?.privacyStatus).toBe('private')
    expect(inputs[1]?.privacyStatus).toBe('shared')
    expect(inputs[2]?.privacyStatus).toBeUndefined()
  })

  it('case 7: regression, input without either field, no fabricated key', async () => {
    const { io, inputs } = makeIO()
    await applyImportPlan(
      planOf([{ xref: 'I1', name: 'Nama I1', gender: 'other' } as unknown as PlannedMember]),
      io,
    )
    expect(inputs[0] !== undefined && 'livingSuggested' in inputs[0]).toBe(false)
    expect(inputs[0]?.privacyStatus).toBeUndefined()
  })

  it('case 8: livingSuggested on PlannedMember reaches memberInput (proven through the result)', async () => {
    const { io, inputs } = makeIO()
    await applyImportPlan(planOf([member('I1', { livingSuggested: true })]), io)
    expect((inputs[0] as unknown as Record<string, unknown>).privacyStatus).toBe('private')
  })
})
