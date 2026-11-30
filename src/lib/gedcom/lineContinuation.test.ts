// Test v464 unit 1b: the CONT/CONC continuation joiner in import line
// reading. CONT joins the payload with U+000A, CONC (5.x legacy)
// joins directly, mixed CRLF/LF/CR line endings are counted correctly,
// and the charsetGate unit 1a integration (BOM strip, rejects passed through).

import { describe, expect, it } from 'vitest'
import {
  resolveAfterCharsetGate,
  resolveLineContinuations,
  splitGedcomLines,
} from './lineContinuation'

describe('splitGedcomLines', () => {
  it('mixed CRLF LF CR EOL counts as one separator per line', () => {
    const lines = splitGedcomLines('0 HEAD\r\n1 NOTE a\n1 NAME b\r0 TRLR')
    expect(lines).toEqual(['0 HEAD', '1 NOTE a', '1 NAME b', '0 TRLR'])
  })

  it('the last line without EOL is still produced', () => {
    expect(splitGedcomLines('0 HEAD\n1 CHAR UTF-8')).toEqual([
      '0 HEAD',
      '1 CHAR UTF-8',
    ])
  })

  it('empty text yields one empty line', () => {
    expect(splitGedcomLines('')).toEqual([''])
  })
})

describe('resolveLineContinuations CONT', () => {
  it('CONT joins the payload with U+000A', () => {
    const text = '0 HEAD\n1 NOTE baris satu\n2 CONT baris dua\n0 TRLR\n'
    const lines = resolveLineContinuations(text)
    const note = lines.find((l) => l.tag === 'NOTE')
    expect(note).toBeDefined()
    expect(note?.payload).toBe('baris satu\nbaris dua')
    expect(note?.line).toBe(2)
  })

  it('consecutive CONT yield many U+000A in a row', () => {
    const text = '0 HEAD\n1 NOTE a\n2 CONT b\n2 CONT c\n0 TRLR\n'
    const note = resolveLineContinuations(text).find((l) => l.tag === 'NOTE')
    expect(note?.payload).toBe('a\nb\nc')
  })

  it('an empty payload on CONT still inserts U+000A', () => {
    const text = '0 HEAD\n1 NOTE a\n2 CONT\n2 CONT b\n0 TRLR\n'
    const note = resolveLineContinuations(text).find((l) => l.tag === 'NOTE')
    expect(note?.payload).toBe('a\n\nb')
  })

  it('an orphan CONT without a level-1 parent is left as a plain line', () => {
    const text = '0 HEAD\n2 CONT yatim\n0 TRLR\n'
    const lines = resolveLineContinuations(text)
    const yatim = lines.find((l) => l.tag === 'CONT')
    expect(yatim).toBeDefined()
    expect(yatim?.payload).toBe('yatim')
  })
})

describe('resolveLineContinuations CONC', () => {
  it('CONC joins without a newline', () => {
    const text = '0 HEAD\n1 NOTE pecah\n2 CONC lanjut\n0 TRLR\n'
    const note = resolveLineContinuations(text).find((l) => l.tag === 'NOTE')
    expect(note?.payload).toBe('pecahlanjut')
  })

  it('mixed CONC and CONT follow their own tags', () => {
    const text = '0 HEAD\n1 NOTE a\n2 CONC b\n2 CONC c\n2 CONT d\n2 CONC e\n0 TRLR\n'
    const note = resolveLineContinuations(text).find((l) => l.tag === 'NOTE')
    expect(note?.payload).toBe('abc\nde')
  })

  it('CONC on a long payload keeps the trailing space of the chunk', () => {
    const text = '0 HEAD\n1 NOTE kata \n2 CONC sambung\n0 TRLR\n'
    const note = resolveLineContinuations(text).find((l) => l.tag === 'NOTE')
    expect(note?.payload).toBe('kata sambung')
  })
})

describe('resolveLineContinuations structure', () => {
  it('a level 0 record xref is read and child level does not leak into another parent', () => {
    const text = [
      '0 @I1@ INDI',
      '1 NOTE milik I1',
      '2 CONT kedua',
      '0 @I2@ INDI',
      '1 NAME x',
      '0 TRLR',
    ].join('\n')
    const lines = resolveLineContinuations(text)
    const i1 = lines.find((l) => l.xref === 'I1')
    expect(i1?.level).toBe(0)
    const note = lines.find((l) => l.tag === 'NOTE')
    expect(note?.payload).toBe('milik I1\nkedua')
    const name = lines.find((l) => l.tag === 'NAME')
    expect(name?.payload).toBe('x')
  })

  it('moving to a new level-1 parent resets the continuation to the new parent', () => {
    const text = '0 HEAD\n1 NOTE a\n1 NAME b\n2 CONT c\n0 TRLR\n'
    const lines = resolveLineContinuations(text)
    const name = lines.find((l) => l.tag === 'NAME')
    expect(name?.payload).toBe('b\nc')
  })

  it('the physical line number is recorded from the first line of the group', () => {
    const text = '0 HEAD\n1 NOTE a\n2 CONT b\n2 CONC c\n0 TRLR\n'
    const note = resolveLineContinuations(text).find((l) => l.tag === 'NOTE')
    expect(note?.line).toBe(2)
  })
})

describe('resolveAfterCharsetGate unit 1a integration', () => {
  it('BOM is stripped and continuations are still joined after the gate', () => {
    const text = '\uFEFF0 HEAD\n1 NOTE a\n2 CONT b\n0 TRLR\n'
    const hasil = resolveAfterCharsetGate(text)
    expect(hasil.ok).toBe(true)
    if (hasil.ok) {
      const note = hasil.lines.find((l) => l.tag === 'NOTE')
      expect(note?.payload).toBe('a\nb')
    }
  })

  it('mixed EOL passes the gate and CONT is joined correctly', () => {
    const text = '0 HEAD\r\n1 NOTE a\r2 CONT b\n0 TRLR\r\n'
    const hasil = resolveAfterCharsetGate(text)
    expect(hasil.ok).toBe(true)
    if (hasil.ok) {
      const note = hasil.lines.find((l) => l.tag === 'NOTE')
      expect(note?.payload).toBe('a\nb')
    }
  })

  it('a gate reject is passed through fail-closed without line resolution', () => {
    const text = '0 HEAD\n1 NOTE buruk\u0000\n0 TRLR\n'
    const hasil = resolveAfterCharsetGate(text)
    expect(hasil.ok).toBe(false)
    if (!hasil.ok) {
      expect(hasil.errors.length).toBeGreaterThan(0)
      expect(hasil.errors[0].code).toBe('c0_control')
    }
  })

  it('a forbidden C1 is still rejected even when the payload has CONT', () => {
    const hasil = resolveAfterCharsetGate('0 HEAD\n1 NOTE a\u0085b\n2 CONT c\n')
    expect(hasil.ok).toBe(false)
  })
})
