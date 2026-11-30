// Public share link payload tests (ADR 0010, main guard).
//
// Invariants proven here:
// 1. Living people's data does NOT leak: a living member without consent (or with
//    a consent other than 'shared') keeps only id, generation, and
//    visible false. All personal values (name, dates, places,
//    occupation, contacts, notes) are absent from the serialized JSON payload.
// 2. The phase 1 gate's safe default is preserved: a NULL or
//    unknown privacyStatus falls back to redact, and incomplete data counts as living.
// 3. Topology is preserved: relationships stay intact, redacted members
//    are still referenced by id, and the summary is always consistent.

import { describe, expect, it } from 'vitest'
import {
  buildPublicTreePayload,
  type ShareSourceMember,
  type ShareSourceRelationship,
} from './public-tree'

const LIVING_PRIVATE = {
  id: 'mem-living-private',
  name: 'Budi Livingprivate',
  nickname: 'Budi',
  birthDate: '1990-04-12',
  birthPlace: 'Bandung',
  profession: 'Engineer',
  education: 'S1',
  gender: 'male',
  isAlive: true,
  privacyStatus: null,
  generation: 2,
// Contact and notes fields are deliberately filled to prove they never
// reach the payload (the server indeed does not forward them).
  email: 'budi@contoh.id',
  phone: '+628110000111',
  notes: 'catatan pribadi keluarga',
  currentLocation: 'Jakarta Selatan',
} as unknown as ShareSourceMember

const LIVING_SHARED: ShareSourceMember = {
  id: 'mem-living-shared',
  name: 'Sari Livingshared',
  birthDate: '1985-09-30',
  gender: 'female',
  isAlive: true,
  privacyStatus: 'shared',
  generation: 2,
}

const DECEASED: ShareSourceMember = {
  id: 'mem-deceased',
  name: 'Buyut Deceased',
  birthDate: '1920-01-02',
  deathDate: '2001-11-23',
  birthPlace: 'Solo',
  gender: 'male',
  isAlive: false,
  privacyStatus: null,
  generation: 1,
}

const RELATIONSHIPS: ShareSourceRelationship[] = [
  { memberId: DECEASED.id, relatedId: LIVING_SHARED.id, type: 'parent' },
  { memberId: DECEASED.id, relatedId: LIVING_PRIVATE.id, type: 'parent' },
]

function build() {
  return buildPublicTreePayload(
    { name: 'Keluarga Contoh', description: 'silsilah contoh' },
    [DECEASED, LIVING_SHARED, LIVING_PRIVATE],
    RELATIONSHIPS,
  )
}

describe('buildPublicTreePayload: living people do not leak', () => {
  it('a living member without consent keeps only id, generation, visible', () => {
    const payload = build()
    const redacted = payload.members.find((m) => m.id === LIVING_PRIVATE.id)
    expect(redacted).toBeDefined()
    expect(redacted).toEqual({
      id: LIVING_PRIVATE.id,
      generation: 2,
      visible: false,
    })
  })

  it('the serialized JSON payload contains none of the living private member\'s personal values', () => {
    const serialized = JSON.stringify(build())
    for (const secret of [
      'Budi Livingprivate',
      'Budi',
      'budi@contoh.id',
      '+628110000111',
      'catatan pribadi keluarga',
      'Jakarta Selatan',
      'Bandung',
      'Engineer',
      '1990-04-12',
    ]) {
      expect(serialized).not.toContain(secret)
    }
  })

  it('contact keys and notes never appear in the payload, whoever the member is', () => {
    const serialized = JSON.stringify(build())
    for (const key of ['email', 'phone', 'notes', 'currentLocation', 'maritalStatus']) {
      expect(serialized).not.toContain(`"${key}"`)
    }
  })

  it('a living member flagged private is redacted the same as one without the flag', () => {
    const payload = buildPublicTreePayload(
      { name: 'T' },
      [{ ...LIVING_PRIVATE, privacyStatus: 'private' }],
      [],
    )
    expect(payload.members[0].visible).toBe(false)
    expect(payload.members[0]).not.toHaveProperty('name')
  })

  it('an unknown privacyStatus falls back to redact and cannot widen the payload', () => {
    const payload = buildPublicTreePayload(
      { name: 'T' },
      [{ ...LIVING_PRIVATE, privacyStatus: 'shared-palsu' }],
      [],
    )
    expect(payload.members[0].visible).toBe(false)
  })

  it('a living member with a death date filled in still counts as living and is redacted', () => {
    const payload = buildPublicTreePayload(
      { name: 'T' },
      [{ ...LIVING_PRIVATE, deathDate: '2030-01-01' }],
      [],
    )
    expect(payload.members[0].visible).toBe(false)
  })

  it('not alive without a death date counts as living: redacted without consent', () => {
    const payload = buildPublicTreePayload(
      { name: 'T' },
      [{ ...DECEASED, isAlive: false, deathDate: null, privacyStatus: null }],
      [],
    )
    expect(payload.members[0].visible).toBe(false)
  })

  it('not alive without a death date but with shared consent appears in full, per the phase 1 gate', () => {
    const payload = buildPublicTreePayload(
      { name: 'T' },
      [{ ...DECEASED, isAlive: false, deathDate: null, privacyStatus: 'shared' }],
      [],
    )
    expect(payload.members[0].visible).toBe(true)
  })
})

describe('buildPublicTreePayload: full members', () => {
  it('a deceased member appears in full without needing consent', () => {
    const payload = build()
    const full = payload.members.find((m) => m.id === DECEASED.id)
    expect(full).toMatchObject({
      id: DECEASED.id,
      visible: true,
      name: 'Buyut Deceased',
      birthDate: '1920-01-02',
      deathDate: '2001-11-23',
      birthPlace: 'Solo',
    })
  })

  it('a living member flagged shared appears in full', () => {
    const payload = build()
    const full = payload.members.find((m) => m.id === LIVING_SHARED.id)
    expect(full).toMatchObject({
      id: LIVING_SHARED.id,
      visible: true,
      name: 'Sari Livingshared',
    })
  })

  it('full members still have no contact keys or notes', () => {
    const payload = build()
    for (const member of payload.members) {
      expect(member).not.toHaveProperty('email')
      expect(member).not.toHaveProperty('phone')
      expect(member).not.toHaveProperty('notes')
    }
  })
})

describe('buildPublicTreePayload: topology and summary', () => {
  it('relationships are forwarded intact even when one side is redacted', () => {
    const payload = build()
    expect(payload.relationships).toEqual([
      { memberId: DECEASED.id, relatedId: LIVING_SHARED.id, type: 'parent' },
      { memberId: DECEASED.id, relatedId: LIVING_PRIVATE.id, type: 'parent' },
    ])
  })

  it('consistent summary: total = visible + redacted', () => {
    const payload = build()
    expect(payload.summary).toEqual({ total: 3, visible: 2, redacted: 1 })
    expect(payload.summary.total).toBe(payload.members.length)
    expect(payload.summary.visible + payload.summary.redacted).toBe(
      payload.summary.total,
    )
  })

  it('an empty payload still has a valid shape', () => {
    const payload = buildPublicTreePayload({ name: 'Kosong' }, [], [])
    expect(payload.members).toEqual([])
    expect(payload.relationships).toEqual([])
    expect(payload.summary).toEqual({ total: 0, visible: 0, redacted: 0 })
  })
})
