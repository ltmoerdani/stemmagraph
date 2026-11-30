// Pure event-level RESN layer test (v133-i).
//
// Test values are taken from the official gedcom.io fixture maximal70.ged:
// the INDI record carries "1 RESN CONFIDENTIAL, LOCKED" (multi-value
// enumset separated by commas), and event-level MARR/DEAT may carry
// RESN itself follows the webtrees Fact.php pattern (notes/298, 299).

import { describe, expect, it } from 'vitest'
import {
  effectiveResn,
  extractEventResn,
  normalizeResnLine,
  type EventResnInput,
} from './event-resn'

// Value snippet from scripts/fixtures-gedcom70/maximal70.ged.
const RESN_RECORD_INDI = 'CONFIDENTIAL, LOCKED'
const RESN_MARR_EVENT = 'CONFIDENTIAL, LOCKED'
const RESN_DEAT_EVENT = 'privacy'

const marrDenganResn: EventResnInput = { resn: RESN_MARR_EVENT }
const deatDenganResn: EventResnInput = { resn: RESN_DEAT_EVENT }
const recordDenganResn: EventResnInput = { resn: RESN_RECORD_INDI }

describe('extractEventResn on the MARR event in fixture maximal70', () => {
  it('a comma-separated multi-value enumset is fully parsed', () => {
    expect(extractEventResn(marrDenganResn)).toEqual([
      'CONFIDENTIAL',
      'LOCKED',
    ])
  })
})

describe('extractEventResn on the DEAT event in fixture maximal70', () => {
  it('lowercase values are normalized to the canonical form', () => {
    expect(extractEventResn(deatDenganResn)).toEqual(['PRIVACY'])
  })
})

describe('effectiveResn precedence: event over record', () => {
  it('event MARR RESN takes precedence over the INDI record RESN', () => {
    const event: EventResnInput = { resn: 'PRIVACY' }
    expect(effectiveResn(event, recordDenganResn)).toEqual(['PRIVACY'])
  })

  it('the record RESN is used only when the event has none', () => {
    expect(effectiveResn(null, recordDenganResn)).toEqual([
      'CONFIDENTIAL',
      'LOCKED',
    ])
    expect(effectiveResn({ resn: null }, recordDenganResn)).toEqual([
      'CONFIDENTIAL',
      'LOCKED',
    ])
  })

  it('event and record both empty returns null', () => {
    expect(effectiveResn(null, null)).toBeNull()
    expect(effectiveResn({ resn: null }, { resn: undefined })).toBeNull()
  })
})

describe('RESN value normalization', () => {
  it('case-insensitive for the three enumset values', () => {
    expect(normalizeResnLine('confidential')).toEqual(['CONFIDENTIAL'])
    expect(normalizeResnLine('Privacy')).toEqual(['PRIVACY'])
    expect(normalizeResnLine('locked')).toEqual(['LOCKED'])
  })

  it('an unknown value is kept raw and intact', () => {
    expect(normalizeResnLine('RAHASIA KELUARGA')).toEqual([
      'RAHASIA KELUARGA',
    ])
    expect(extractEventResn({ resn: 'CUSTOM-VALUE' })).toEqual([
      'CUSTOM-VALUE',
    ])
  })
})

describe('multi-event combination in one record', () => {
  it('each event is extracted independently, an event without RESN yields nothing', () => {
    const marr: EventResnInput = { resn: RESN_MARR_EVENT }
    const deat: EventResnInput = { resn: RESN_DEAT_EVENT }
    const buri: EventResnInput = {}
    expect(extractEventResn(marr)).toEqual(['CONFIDENTIAL', 'LOCKED'])
    expect(extractEventResn(deat)).toEqual(['PRIVACY'])
    expect(extractEventResn(buri)).toBeNull()
  })
})

describe('GEDCOM wire-level payload shape', () => {
  it('a RESN-tagged sub-structure is read from the parser payload', () => {
    const event: EventResnInput = {
      sub: [
        { tag: 'DATE', value: '1998' },
        { tag: 'RESN', value: 'CONFIDENTIAL, LOCKED' },
      ],
    }
    expect(extractEventResn(event)).toEqual(['CONFIDENTIAL', 'LOCKED'])
  })

  it('lowercase tags from an alternative parser are still read', () => {
    const event: EventResnInput = { sub: [{ tag: 'resn', value: 'locked' }] }
    expect(extractEventResn(event)).toEqual(['LOCKED'])
  })
})
