import { describe, expect, it } from 'vitest';
import {
  isIdempotentNoOpRevoke,
  parseConsentBody,
  replayConsentState,
  targetPrivacyStatus,
} from './dispatch';
import { createRecord, initState, applyRecord } from './record';

const T0 = '2026-09-16T00:00:00.000Z';
const T1 = '2026-09-16T01:00:00.000Z';
const T2 = '2026-09-16T02:00:00.000Z';

describe('parseConsentBody', () => {
  it('a valid grant body with note is accepted', () => {
    const r = parseConsentBody({ action: 'grant', scope: 'research', note: 'ok' });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.action).toBe('grant');
      expect(r.scope).toBe('research');
      expect(r.note).toBe('ok');
    }
  });

  it('a valid revoke body without note is accepted', () => {
    const r = parseConsentBody({ action: 'revoke', scope: 'research' });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.action).toBe('revoke');
      expect(r.note).toBeUndefined();
    }
  });

  it('an unknown action is rejected', () => {
    const r = parseConsentBody({ action: 'delete', scope: 'research' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('CONSENT_ACTION_INVALID');
  });

  it('an empty scope is rejected', () => {
    const r = parseConsentBody({ action: 'grant', scope: '  ' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('CONSENT_SCOPE_REQUIRED');
  });

  it('a non-string note is rejected', () => {
    const r = parseConsentBody({ action: 'grant', scope: 'research', note: 42 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('CONSENT_NOTE_INVALID');
  });
});

describe('targetPrivacyStatus', () => {
  it('revoke maps to private', () => {
    expect(targetPrivacyStatus('revoke')).toBe('private');
  });

  it('grant and regrant map to shared', () => {
    expect(targetPrivacyStatus('grant')).toBe('shared');
    expect(targetPrivacyStatus('regrant')).toBe('shared');
  });
});

describe('isIdempotentNoOpRevoke (v424 phase 2a)', () => {
  it('revoke over a ledger with no history at all = idempotent no-op', () => {
    expect(isIdempotentNoOpRevoke('revoke', initState())).toBe(true);
  });

  it('revoke over an already revoked state = idempotent no-op', () => {
    const revoked = applyRecord(
      applyRecord(initState(), createRecord('m1', 'grant', 'research', T0)),
      createRecord('m1', 'revoke', 'research', T1),
    );
    expect(revoked.granted).toBe(false);
    expect(isIdempotentNoOpRevoke('revoke', revoked)).toBe(true);
  });

  it('revoke over an active grant is NOT a no-op (must write a ledger row)', () => {
    const granted = applyRecord(initState(), createRecord('m1', 'grant', 'research', T0));
    expect(isIdempotentNoOpRevoke('revoke', granted)).toBe(false);
  });

  it('regrant over revoked is NOT a no-op', () => {
    const revoked = applyRecord(
      applyRecord(initState(), createRecord('m1', 'grant', 'research', T0)),
      createRecord('m1', 'revoke', 'research', T1),
    );
    expect(isIdempotentNoOpRevoke('regrant', revoked)).toBe(false);
  });

  it('revoke after regrant (granted true again) is NOT a no-op', () => {
    const regranted = applyRecord(
      applyRecord(
        applyRecord(initState(), createRecord('m1', 'grant', 'research', T0)),
        createRecord('m1', 'revoke', 'research', T1),
      ),
      createRecord('m1', 'regrant', 'research', T2),
    );
    expect(regranted.granted).toBe(true);
    expect(isIdempotentNoOpRevoke('revoke', regranted)).toBe(false);
  });
});

describe('replayConsentState', () => {
  it('replaying a grant then revoke ledger yields granted false', () => {
    const state = replayConsentState([
      { id: 'rec_1', memberId: 'm1', action: 'grant', scope: 'research', note: null, at: new Date(T0) },
      { id: 'rec_2', memberId: 'm1', action: 'revoke', scope: 'research', note: null, at: new Date(T1) },
    ]);
    expect(state.granted).toBe(false);
    expect(state.records).toHaveLength(2);
  });

  it('a corrupt ledger (revoke without grant) throws an Error', () => {
    expect(() =>
      replayConsentState([
        { id: 'rec_1', memberId: 'm1', action: 'revoke', scope: 'research', note: null, at: new Date(T0) },
      ]),
    ).toThrow(Error);
  });

  it('replay is consistent with the reducer used directly (grant revoke regrant)', () => {
    const direct = applyRecord(applyRecord(applyRecord(initState(), createRecord('m1', 'grant', 'research', T0)), createRecord('m1', 'revoke', 'research', T1)), createRecord('m1', 'regrant', 'research', T2));
    const replayed = replayConsentState([
      { id: 'rec_1', memberId: 'm1', action: 'grant', scope: 'research', note: null, at: new Date(T0) },
      { id: 'rec_2', memberId: 'm1', action: 'revoke', scope: 'research', note: null, at: new Date(T1) },
      { id: 'rec_3', memberId: 'm1', action: 'regrant', scope: 'research', note: null, at: new Date(T2) },
    ]);
    expect(replayed.granted).toBe(true);
    expect(replayed.records.map((r) => r.action)).toEqual(direct.records.map((r) => r.action));
  });
});
