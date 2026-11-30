import { describe, expect, it } from 'vitest';
import { resolveSelfConsentAccess } from './self-consent';

describe('resolveSelfConsentAccess (v408)', () => {
  const base = {
    viewerEmail: ' anggota@keluarga.id ',
    memberEmail: 'Anggota@Keluarga.id',
    memberId: 'm-123',
    targetMemberId: 'm-123',
  };

  it('passes when emails match after trim/lowercase and the id is identical', () => {
    expect(resolveSelfConsentAccess(base)).toEqual({ ok: true });
  });

  it('passes when both emails are already clean and identical', () => {
    expect(
      resolveSelfConsentAccess({ ...base, viewerEmail: 'a@b.id', memberEmail: 'a@b.id' }),
    ).toEqual({ ok: true });
  });

  it('rejects EMAIL_MISSING when viewerEmail is empty', () => {
    expect(resolveSelfConsentAccess({ ...base, viewerEmail: null })).toEqual({
      ok: false,
      reason: 'EMAIL_MISSING',
    });
  });

  it('rejects EMAIL_MISSING when memberEmail is an empty string', () => {
    expect(resolveSelfConsentAccess({ ...base, memberEmail: '   ' })).toEqual({
      ok: false,
      reason: 'EMAIL_MISSING',
    });
  });

  it('rejects NOT_SELF when the emails differ even though the id is identical', () => {
    expect(resolveSelfConsentAccess({ ...base, memberEmail: 'lain@keluarga.id' })).toEqual({
      ok: false,
      reason: 'NOT_SELF',
    });
  });

  it('rejects NOT_SELF when the path member id differs from the target', () => {
    expect(resolveSelfConsentAccess({ ...base, targetMemberId: 'm-lain' })).toEqual({
      ok: false,
      reason: 'NOT_SELF',
    });
  });
});
