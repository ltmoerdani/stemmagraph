// Test v464 unit 1a: gate charset byte-level spec GEDCOM 7.
// Fail-closed, BOM opsional ter-strip, HEAD.CHAR tidak dituntut
// (tag CHAR dihapus di GEDCOM 7), EOL campur CR/LF/CRLF diterima.
// GEDCOM 7 mewajibkan UTF-8: teks Unicode printable (diakritik, CJK)
// LOLOS; hanya C0 di luar 09/0A/0D, DEL, C1, dan noncharacter yang ditolak.

import { describe, expect, it } from 'vitest'
import { runCharsetGate } from './charsetGate'

describe('runCharsetGate', () => {
  it('berkas bersih lolos tanpa perubahan teks', () => {
    const berkas = '0 HEAD\n1 NOTE teks biasa\n0 TRLR\n'
    const hasil = runCharsetGate(berkas)
    expect(hasil).toEqual({ ok: true, text: berkas })
  })

  it('nama ber-diakritik ("José Müller") lolos gate UTF-8', () => {
    const berkas = '0 @I1@ INDI\n1 NAME José Müller\n0 TRLR\n'
    expect(runCharsetGate(berkas)).toEqual({ ok: true, text: berkas })
  })

  it('nama CJK ("山田 太郎") lolos gate UTF-8', () => {
    const berkas = '0 @I1@ INDI\n1 NAME 山田 太郎\n0 TRLR\n'
    expect(runCharsetGate(berkas)).toEqual({ ok: true, text: berkas })
  })

  it('C0 U+0001 ditolak dengan kode c0_control dan offset byte', () => {
    const hasil = runCharsetGate('a\u0001b')
    expect(hasil.ok).toBe(false)
    if (!hasil.ok) {
      expect(hasil.errors[0].code).toBe('c0_control')
      expect(hasil.errors[0].byteOffset).toBe(1)
    }
  })

  it('byte C1 ditolak dengan pesan offset byte', () => {
    const hasil = runCharsetGate('AB\u0085CD')
    expect(hasil.ok).toBe(false)
    if (!hasil.ok) {
      expect(hasil.errors[0].byteOffset).toBe(2)
      expect(hasil.errors[0].code).toBe('c1_control')
      expect(hasil.errors[0].message).toContain('offset byte 2')
    }
  })

  it('DEL 0x7F ditolak pada offset yang tepat', () => {
    const hasil = runCharsetGate('abc\u007Fdef')
    expect(hasil.ok).toBe(false)
    if (!hasil.ok) {
      expect(hasil.errors[0].byteOffset).toBe(3)
      expect(hasil.errors[0].code).toBe('del')
    }
  })

  it('BOM awal opsional: lolos dan ter-strip', () => {
    const hasil = runCharsetGate('\uFEFF0 HEAD')
    expect(hasil).toEqual({ ok: true, text: '0 HEAD' })
  })

  it('noncharacter U+FFFE ditolak', () => {
    const hasil = runCharsetGate('x\uFFFEy')
    expect(hasil.ok).toBe(false)
    if (!hasil.ok) {
      expect(hasil.errors[0].code).toBe('noncharacter')
      expect(hasil.errors[0].byteOffset).toBe(1)
    }
  })

  it('noncharacter U+FFFF ditolak dengan kode noncharacter', () => {
    const hasil = runCharsetGate('x\uFFFFy')
    expect(hasil.ok).toBe(false)
    if (!hasil.ok) {
      expect(hasil.errors[0].code).toBe('noncharacter')
      expect(hasil.errors[0].byteOffset).toBe(1)
    }
  })

  it('EOL campur CR, LF, CRLF lolos', () => {
    const berkas = '0 HEAD\r1 NOTE a\n2 CONT b\r\n0 TRLR\n'
    const hasil = runCharsetGate(berkas)
    expect(hasil.ok).toBe(true)
  })
})
