// Unit test helper eventDateValueGed + wiring BIRT/DEAT (v116 iv-c).
//
// Focus: Ged column preference through datePayloadFromGed + toGedcomDateValue,
// semantic separation of FROM-TO (period) vs BET-AND (range), legacy fallback
// parseEventDate + formatGedcomDateValue without sharpening, raw fallback
// byte-preserved, and byte equality with the pure legacy path when the column
// Ged empty. A wire-level case confirms DATE reaches the exportGedcom70 output.

import { describe, expect, it } from 'vitest'
import {
  eventDateValueGed,
  exportGedcom70,
  type EventDateInput,
} from './exportGedcom70'
import type { FamilyMemberRecord } from '../adapters/types'

function member(
  partial: Partial<FamilyMemberRecord> & Pick<FamilyMemberRecord, 'id'>,
): FamilyMemberRecord {
  return {
    treeId: 'tree-1',
    name: `Nama ${partial.id}`,
    birthDate: '1 JAN 1990',
    gender: 'male',
    isAlive: true,
    generation: 1,
    maritalStatus: 'single',
    ...partial,
  }
}

describe('eventDateValueGed: Ged column preference', () => {
  it('exact year from the Ged column wins over the legacy raw', () => {
    const input: EventDateInput = { raw: '1 JAN 1990', ged: '1902' }
    expect(eventDateValueGed(input)).toBe('1902')
  })

  it('FROM-TO period is serialized intact via toGedcomDateValue', () => {
    const input: EventDateInput = { raw: '', ged: 'FROM 1900 TO 1910' }
    expect(eventDateValueGed(input)).toBe('FROM 1900 TO 1910')
  })

  it('BET-AND range is serialized intact via toGedcomDateValue', () => {
    const input: EventDateInput = { raw: '', ged: 'BET 1900 AND 1910' }
    expect(eventDateValueGed(input)).toBe('BET 1900 AND 1910')
  })

  it('ABT keeps the approx modifier', () => {
    const input: EventDateInput = { raw: null, ged: 'ABT 1875' }
    expect(eventDateValueGed(input)).toBe('ABT 1875')
  })

  it('CAL keeps the calculated modifier', () => {
    const input: EventDateInput = { raw: null, ged: 'CAL 1875' }
    expect(eventDateValueGed(input)).toBe('CAL 1875')
  })

  it('EST keeps the estimated modifier', () => {
    const input: EventDateInput = { raw: null, ged: 'EST 1850' }
    expect(eventDateValueGed(input)).toBe('EST 1850')
  })

  it('the phrase is wrapped in parentheses without changing its content', () => {
    const input: EventDateInput = {
      raw: null,
      ged: 'sometime after the war',
    }
    expect(eventDateValueGed(input)).toBe('(sometime after the war)')
  })
})

describe('eventDateValueGed: FROM-TO vs BET-AND semantics', () => {
  it('FROM-TO and BET-AND serializations are not swapped', () => {
    const period: EventDateInput = { raw: null, ged: 'FROM 1900 TO 1910' }
    const range: EventDateInput = { raw: null, ged: 'BET 1900 AND 1910' }
    expect(eventDateValueGed(period)).toBe('FROM 1900 TO 1910')
    expect(eventDateValueGed(range)).toBe('BET 1900 AND 1910')
    expect(eventDateValueGed(period)).not.toBe(eventDateValueGed(range))
  })
})

describe('eventDateValueGed: legacy fallback without sharpening', () => {
  it('legacy ABT stays approximate, no sharpening to exact', () => {
    const input: EventDateInput = { raw: 'ABT 1900', ged: null }
    expect(eventDateValueGed(input)).toBe('ABT 1900')
  })

  it('a legacy BET-AND range stays a range', () => {
    const input: EventDateInput = { raw: 'BET 1900 AND 1910', ged: null }
    expect(eventDateValueGed(input)).toBe('BET 1900 AND 1910')
  })

  it('legacy EST is not recognized by the old parser and stays byte-preserved', () => {
    const input: EventDateInput = { raw: 'EST 1850', ged: null }
    expect(eventDateValueGed(input)).toBe('EST 1850')
  })

  it('a malformed legacy string is passed through as-is (raw fallback)', () => {
    const input: EventDateInput = { raw: 'musim panas 1945', ged: null }
    expect(eventDateValueGed(input)).toBe('musim panas 1945')
  })

  it('empty Ged column (whitespace string) falls back to the legacy path', () => {
    const input: EventDateInput = { raw: '1901', ged: '   ' }
    expect(eventDateValueGed(input)).toBe('1901')
  })
})

describe('eventDateValueGed: parity with the pure legacy path', () => {
  it('empty Ged column (null/undefined/absent) yields identical bytes', () => {
    const raws = ['12 MAR 1945', 'MAR 1945', '1945', '1945-03-12']
    for (const raw of raws) {
      const bare = eventDateValueGed({ raw })
      const nulled = eventDateValueGed({ raw, ged: null })
      const undefinedGed = eventDateValueGed({ raw, ged: undefined })
      expect(bare).toBe(nulled)
      expect(bare).toBe(undefinedGed)
    }
    expect(eventDateValueGed({ raw: '1945-03-12', ged: null })).toBe(
      '12 MAR 1945',
    )
  })
})

describe('BIRT/DEAT wiring on the export output', () => {
  it('BIRT.DATE and DEAT.DATE use the Ged column payload in the output', () => {
    const m = member({
      id: 'a',
      birthDate: '1 JAN 1900',
      birthDateGed: 'FROM 1900 TO 1910',
      isAlive: false,
      deathDate: '5 JUN 1930',
      deathDateGed: 'BET 1920 AND 1930',
    })
    const { gedcom } = exportGedcom70({
      members: [m],
      relationships: [],
      exportedAt: new Date('2026-09-18T00:00:00Z'),
    })
    const lines = gedcom.split('\n')
    const birt = lines.indexOf('1 BIRT')
    const deat = lines.indexOf('1 DEAT')
    expect(birt).toBeGreaterThan(0)
    expect(deat).toBeGreaterThan(birt)
    expect(lines[birt + 1]).toBe('2 DATE FROM 1900 TO 1910')
    expect(lines[deat + 1]).toBe('2 DATE BET 1920 AND 1930')
  })

  it('the Ged column takes precedence over raw on DATE output', () => {
    const m = member({
      id: 'a',
      birthDate: '1 JAN 1990',
      birthDateGed: '1902',
    })
    const { gedcom } = exportGedcom70({
      members: [m],
      relationships: [],
      exportedAt: new Date('2026-09-18T00:00:00Z'),
    })
    expect(gedcom).toContain('2 DATE 1902')
    expect(gedcom).not.toContain('2 DATE 1 JAN 1990')
  })
})
