// Unit tests for mapping GEDCOM 7 RESN to privacyStatus (v128-i).
//
// Coverage: both mapping directions, lowercase tolerance, safe defaults for
// empty and malformed input, round-trip, and the round-trip asymmetry that is
// documented as an intentional safe default.

import { describe, expect, it } from 'vitest'
import {
  privacyStatusToResn,
  RESN_LEVELS,
  resnToPrivacyStatus,
} from './resn'

describe('resnToPrivacyStatus', () => {
  it('maps CONFIDENTIAL to private', () => {
    expect(resnToPrivacyStatus('CONFIDENTIAL')).toBe('private')
  })

  it('maps PRIVACY to private', () => {
    expect(resnToPrivacyStatus('PRIVACY')).toBe('private')
  })

  it('maps LOCKED to private', () => {
    expect(resnToPrivacyStatus('LOCKED')).toBe('private')
  })

  it('tolerantly accepts lowercase (confidential, privacy, locked)', () => {
    expect(resnToPrivacyStatus('confidential')).toBe('private')
    expect(resnToPrivacyStatus('privacy')).toBe('private')
    expect(resnToPrivacyStatus('locked')).toBe('private')
  })

  it('maps null to null (status unknown)', () => {
    expect(resnToPrivacyStatus(null)).toBeNull()
  })

  it('maps undefined to null (status unknown)', () => {
    expect(resnToPrivacyStatus(undefined)).toBeNull()
  })

  it('maps an empty string to null', () => {
    expect(resnToPrivacyStatus('')).toBeNull()
  })
})

describe('privacyStatusToResn', () => {
  it('maps shared to null (explicit consent, no RESN is output)', () => {
    expect(privacyStatusToResn('shared')).toBeNull()
  })

  it('maps private to PRIVACY', () => {
    expect(privacyStatusToResn('private')).toBe('PRIVACY')
  })

  it('maps null to PRIVACY (safe default, consistent with the NULL living = redact gate)', () => {
    expect(privacyStatusToResn(null)).toBe('PRIVACY')
  })

  it('maps undefined to PRIVACY (safe default)', () => {
    expect(privacyStatusToResn(undefined)).toBe('PRIVACY')
  })

  it('maps a junk value TOPSECRET to PRIVACY (malformed data does not widen access)', () => {
    expect(privacyStatusToResn('TOPSECRET')).toBe('PRIVACY')
  })
})

describe('round-trip and constants', () => {
  it('round-trip private -> PRIVACY -> private is stable', () => {
    expect(resnToPrivacyStatus(privacyStatusToResn('private'))).toBe('private')
  })

  it('round-trip NULL -> PRIVACY -> private: explicit asymmetry, safe default', () => {
    // NULL (not recorded) is exported as PRIVACY so access is not widened; the
    // import back naturally falls to 'private', not NULL again.
    expect(privacyStatusToResn(null)).toBe('PRIVACY')
    expect(resnToPrivacyStatus(privacyStatusToResn(null))).toBe('private')
  })

  it('round-trip shared -> null -> null: explicit asymmetry, honest comment', () => {
    // 'shared' consent is exported without RESN; there is no way to reconstruct
    // consent from a file without RESN, so the import back yields null (the
    // caller writes NULL to the DB, which is reduced for living members and
    // never leaks).
    expect(privacyStatusToResn('shared')).toBeNull()
    expect(resnToPrivacyStatus(privacyStatusToResn('shared'))).toBeNull()
  })

  it('RESN_LEVELS has length 3 and exactly matches the GEDCOM 7 enumset', () => {
    expect(RESN_LEVELS).toHaveLength(3)
    expect(RESN_LEVELS).toEqual(['CONFIDENTIAL', 'PRIVACY', 'LOCKED'])
  })

  it('determinism: two calls yield the same value', () => {
    for (const status of ['shared', 'private', null, undefined, 'TOPSECRET']) {
      expect(privacyStatusToResn(status)).toBe(privacyStatusToResn(status))
    }
    for (const resn of ['CONFIDENTIAL', 'PRIVACY', 'LOCKED', 'privacy', null, undefined, '']) {
      expect(resnToPrivacyStatus(resn)).toBe(resnToPrivacyStatus(resn))
    }
  })
})
