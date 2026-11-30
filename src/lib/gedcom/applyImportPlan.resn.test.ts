// Test v130-ii: privacyStatus from PlannedMember is passed through intact
// to CreateMemberInput via memberInput, and undefined stays undefined
// (regression: a member without RESN gets no fabricated field).

import { describe, expect, it } from 'vitest'
import { applyImportPlan } from './applyImportPlan'
import type { CreateMemberInput, ImportApplyIO } from './applyImportPlan'
import type { ImportPlan, PlannedMember } from './importPlan'

function member(
  xref: string | undefined,
  privacyStatus?: 'shared' | 'private',
): PlannedMember {
  return {
    xref,
    name: `Nama ${xref ?? 'anon'}`,
    gender: 'other',
    birthDate: undefined,
    birthPlace: undefined,
    deathDate: undefined,
    deathPlace: undefined,
    privacyStatus,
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

describe('v130-ii: CreateMemberInput forwards privacyStatus', () => {
  it('private member (multi RESN) passes privacyStatus private through', async () => {
    const { io, inputs } = makeIO()
    await applyImportPlan(planOf([member('I1', 'private')]), io)
    expect(inputs[0]?.privacyStatus).toBe('private')
  })

  it('member without RESN does not add a privacyStatus field (regression)', async () => {
    const { io, inputs } = makeIO()
    await applyImportPlan(planOf([member('I1')]), io)
    expect(inputs[0]?.privacyStatus).toBeUndefined()
    expect(inputs[0] !== undefined && 'privacyStatus' in inputs[0]).toBe(true)
  })

  it('several members: per-member values are not swapped', async () => {
    const { io, inputs } = makeIO()
    await applyImportPlan(planOf([member('I1', 'private'), member('I2')]), io)
    expect(inputs[0]?.privacyStatus).toBe('private')
    expect(inputs[1]?.privacyStatus).toBeUndefined()
  })
})
