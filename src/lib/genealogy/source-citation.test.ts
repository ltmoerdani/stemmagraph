import { describe, expect, it } from 'vitest'

import { makeEvent } from './genealogical-event'
import {
  buildCitationsForMember,
  isQuayLevel,
  isSourceCategory,
  makeCitation,
  makeSource,
  sourQuayLines,
  QUAY_LEVELS,
  SOURCE_CATEGORIES,
  type GenealogicalCitation,
  type GenealogicalSource,
} from './source-citation'

const sumberAkta = (): GenealogicalSource =>
  makeSource({
    id: 'src-akta-01',
    title: 'Akta Kelahiran No. 12/1901 Notariat Bandung',
    category: 'birth',
    reference: 'Arsip Kota Bandung, lembar 3',
    author: 'Notariat Bandung',
  })

const eventBirt = () =>
  makeEvent({ id: 'evt-birt-1', kind: 'BIRT', date: '12 Agustus 1901', place: 'Bandung' })

const eventDeat = () =>
  makeEvent({ id: 'evt-deat-1', kind: 'DEAT', date: '2 Februari 1970' })

const eventMarr = () =>
  makeEvent({ id: 'evt-marr-1', kind: 'MARR', date: '10 Mei 1925' })

const memberDenganSumber = () => ({
  id: 'mem-001',
  sourceIds: ['src-akta-01', 'src-hilang'],
})

describe('makeSource (v419 AC2)', () => {
  it('creates a complete source with id, title, category, reference, and author', () => {
    const source = sumberAkta()
    expect(source).toEqual({
      id: 'src-akta-01',
      title: 'Akta Kelahiran No. 12/1901 Notariat Bandung',
      category: 'birth',
      reference: 'Arsip Kota Bandung, lembar 3',
      author: 'Notariat Bandung',
      note: undefined,
    })
  })

  it('defaults category to other when not provided', () => {
    const source = makeSource({ id: 'src-x', title: 'Catatan keluarga' })
    expect(source.category).toBe('other')
  })

  it.each(['', '   ', undefined])('rejects an empty id %j', (id) => {
    expect(() => makeSource({ id: id as string, title: 'Judul' })).toThrow(/source id is required/i)
  })

  it.each(['', '   ', undefined])('rejects an empty title %j', (title) => {
    expect(() => makeSource({ id: 'src-y', title: title as string })).toThrow(/source title is required/i)
  })

  it('rejects a category outside SOURCE_CATEGORIES with a clear message', () => {
    expect(() =>
      makeSource({ id: 'src-z', title: 'Judul', category: 'arsip-langka' as never }),
    ).toThrow(/unknown source category/)
  })

  it('SOURCE_CATEGORIES contains 6 categories without a commercial code', () => {
    expect(SOURCE_CATEGORIES).toHaveLength(6)
    expect(isSourceCategory('census')).toBe(true)
    expect(isSourceCategory('CENSUS')).toBe(false)
  })
})

describe('makeCitation (v419 AC2)', () => {
  it('creates a complete citation with explicit quay', () => {
    const citation = makeCitation({
      id: 'cit-1',
      sourceId: 'src-akta-01',
      memberId: 'mem-001',
      eventId: 'evt-birt-1',
      eventKind: 'BIRT',
      quay: 2,
      page: 'lembar 3',
    })
    expect(citation).toEqual({
      id: 'cit-1',
      sourceId: 'src-akta-01',
      memberId: 'mem-001',
      eventId: 'evt-birt-1',
      eventKind: 'BIRT',
      quay: 2,
      page: 'lembar 3',
      note: undefined,
    })
  })

  it('defaults quay to 3 (direct evidence) when not provided', () => {
    const citation = makeCitation({
      id: 'cit-2',
      sourceId: 'src-akta-01',
      memberId: 'mem-001',
      eventId: 'evt-deat-1',
      eventKind: 'DEAT',
    })
    expect(citation.quay).toBe(3)
  })

  it.each(['BIRT', 'DEAT', 'MARR'] as const)('accepts eventKind %s', (kind) => {
    const citation = makeCitation({
      id: 'cit-k-' + kind,
      sourceId: 'src-akta-01',
      memberId: 'mem-001',
      eventId: 'evt-x',
      eventKind: kind,
    })
    expect(citation.eventKind).toBe(kind)
  })

  it('rejects an eventKind outside EVENT_KINDS', () => {
    expect(() =>
      makeCitation({
        id: 'cit-bad',
        sourceId: 'src-akta-01',
        memberId: 'mem-001',
        eventId: 'evt-x',
        eventKind: 'BAPM',
      }),
    ).toThrow(/unknown citation eventKind/)
  })

  it.each([4, -1, 1.5, NaN])('rejects an invalid quay %j', (quay) => {
    expect(() =>
      makeCitation({
        id: 'cit-q',
        sourceId: 'src-akta-01',
        memberId: 'mem-001',
        eventId: 'evt-x',
        eventKind: 'MARR',
        quay: quay as never,
      }),
    ).toThrow(/citation quay/)
  })

  it.each(['', '   ', undefined])('rejects an empty sourceId %j', (sourceId) => {
    expect(() =>
      makeCitation({
        id: 'cit-s',
        sourceId: sourceId as string,
        memberId: 'mem-001',
        eventId: 'evt-x',
        eventKind: 'BIRT',
      }),
    ).toThrow(/citation sourceId is required/i)
  })

  it('QUAY_LEVELS is exactly 0 to 3 and isQuayLevel is consistent', () => {
    expect(QUAY_LEVELS).toEqual([0, 1, 2, 3])
    expect(isQuayLevel(0)).toBe(true)
    expect(isQuayLevel(3)).toBe(true)
    expect(isQuayLevel('3')).toBe(false)
  })
})

describe('buildCitationsForMember (v419 AC2)', () => {
  it('maps BIRT/DEAT/MARR events times valid sourceIds into citations', () => {
    const citations = buildCitationsForMember(
      memberDenganSumber(),
      [eventBirt(), eventDeat(), eventMarr()],
      [sumberAkta()],
    )
    expect(citations).toHaveLength(3)
    expect(citations.map((c: GenealogicalCitation) => c.eventKind)).toEqual(['BIRT', 'DEAT', 'MARR'])
    expect(citations.every((c: GenealogicalCitation) => c.sourceId === 'src-akta-01')).toBe(true)
    expect(citations.every((c: GenealogicalCitation) => c.memberId === 'mem-001')).toBe(true)
    expect(citations[0]?.id).toBe('cit-mem-001-birt-src-akta-01')
  })

  it('skips sourceIds absent from the sources catalog (no dangling citation)', () => {
    const citations = buildCitationsForMember(
      memberDenganSumber(),
      [eventBirt()],
      [sumberAkta()],
    )
    expect(citations).toHaveLength(1)
    expect(citations[0]?.id).toBe('cit-mem-001-birt-src-akta-01')
  })

  it('a member without sourceIds yields an empty list without error', () => {
    const citations = buildCitationsForMember({ id: 'mem-002' }, [eventBirt()], [sumberAkta()])
    expect(citations).toEqual([])
  })

  it('passes options.quay to all resulting citations', () => {
    const citations = buildCitationsForMember(
      memberDenganSumber(),
      [eventDeat()],
      [sumberAkta()],
      { quay: 1 },
    )
    expect(citations[0]?.quay).toBe(1)
  })

  it('sourQuayLines produces SOUR/QUAY GEDCOM 7 pattern lines, PAGE only when present', () => {
    const denganPage = makeCitation({
      id: 'cit-p',
      sourceId: 'src-akta-01',
      memberId: 'mem-001',
      eventId: 'evt-birt-1',
      eventKind: 'BIRT',
      quay: 3,
      page: 'lembar 3',
    })
    expect(sourQuayLines(denganPage)).toEqual([
      '1 SOUR @src-akta-01@',
      '2 QUAY 3',
      '2 PAGE lembar 3',
    ])

    const tanpaPage = makeCitation({
      id: 'cit-np',
      sourceId: 'src-akta-01',
      memberId: 'mem-001',
      eventId: 'evt-deat-1',
      eventKind: 'DEAT',
      quay: 0,
    })
    expect(sourQuayLines(tanpaPage)).toEqual(['1 SOUR @src-akta-01@', '2 QUAY 0'])
  })
})
