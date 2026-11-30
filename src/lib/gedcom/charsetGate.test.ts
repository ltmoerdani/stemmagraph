// Test v464 unit 1a: byte-level charset gate for the GEDCOM 7 spec.
// Fail-closed, an optional BOM is stripped, HEAD.CHAR is not required (the
// CHAR tag was removed in GEDCOM 7), and mixed CR/LF/CRLF line endings are
// accepted. GEDCOM 7 mandates UTF-8: printable Unicode text (diacritics,
// CJK) PASSES; only C0 outside 09/0A/0D, DEL, C1, and noncharacters are
// rejected.

import { describe, expect, it } from 'vitest'
import { runCharsetGate } from './charsetGate'

describe('runCharsetGate', () => {
  it('a clean file passes with no text changes', () => {
    const berkas = '0 HEAD\n1 NOTE teks biasa\n0 TRLR\n'
    const hasil = runCharsetGate(berkas)
    expect(hasil).toEqual({ ok: true, text: berkas })
  })

  it('a diacritic name ("José Müller") passes the UTF-8 gate', () => {
    const berkas = '0 @I1@ INDI\n1 NAME José Müller\n0 TRLR\n'
    expect(runCharsetGate(berkas)).toEqual({ ok: true, text: berkas })
  })

  it('a CJK name ("山田 太郎") passes the UTF-8 gate', () => {
    const berkas = '0 @I1@ INDI\n1 NAME 山田 太郎\n0 TRLR\n'
    expect(runCharsetGate(berkas)).toEqual({ ok: true, text: berkas })
  })

  it('C0 U+0001 is rejected with code c0_control and a byte offset', () => {
    const hasil = runCharsetGate('a\u0001b')
    expect(hasil.ok).toBe(false)
    if (!hasil.ok) {
      expect(hasil.errors[0].code).toBe('c0_control')
      expect(hasil.errors[0].byteOffset).toBe(1)
    }
  })

  it('a C1 byte is rejected with a byte offset message', () => {
    const hasil = runCharsetGate('AB\u0085CD')
    expect(hasil.ok).toBe(false)
    if (!hasil.ok) {
      expect(hasil.errors[0].byteOffset).toBe(2)
      expect(hasil.errors[0].code).toBe('c1_control')
      expect(hasil.errors[0].message).toContain('byte offset 2')
    }
  })

  it('DEL 0x7F is rejected at the exact offset', () => {
    const hasil = runCharsetGate('abc\u007Fdef')
    expect(hasil.ok).toBe(false)
    if (!hasil.ok) {
      expect(hasil.errors[0].byteOffset).toBe(3)
      expect(hasil.errors[0].code).toBe('del')
    }
  })

  it('leading BOM is optional: passes and is stripped', () => {
    const hasil = runCharsetGate('\uFEFF0 HEAD')
    expect(hasil).toEqual({ ok: true, text: '0 HEAD' })
  })

  it('noncharacter U+FFFE is rejected', () => {
    const hasil = runCharsetGate('x\uFFFEy')
    expect(hasil.ok).toBe(false)
    if (!hasil.ok) {
      expect(hasil.errors[0].code).toBe('noncharacter')
      expect(hasil.errors[0].byteOffset).toBe(1)
    }
  })

  it('noncharacter U+FFFF is rejected with code noncharacter', () => {
    const hasil = runCharsetGate('x\uFFFFy')
    expect(hasil.ok).toBe(false)
    if (!hasil.ok) {
      expect(hasil.errors[0].code).toBe('noncharacter')
      expect(hasil.errors[0].byteOffset).toBe(1)
    }
  })

  it('mixed CR, LF, CRLF line endings pass', () => {
    const berkas = '0 HEAD\r1 NOTE a\n2 CONT b\r\n0 TRLR\n'
    const hasil = runCharsetGate(berkas)
    expect(hasil.ok).toBe(true)
  })
})
