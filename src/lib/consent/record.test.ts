import { describe, expect, it } from 'vitest';
import {
  ConsentLedgerError,
  applyRecord,
  createRecord,
  initState,
  type ConsentState,
} from './record';

const T0 = '2026-09-16T00:00:00.000Z';
const T1 = '2026-09-16T01:00:00.000Z';
const T2 = '2026-09-16T02:00:00.000Z';

function grantedState(): ConsentState {
  const grant = createRecord('m1', 'grant', 'newsletter', T0);
  return applyRecord(initState(), grant);
}

describe('consent record', () => {
  it('first grant is OK and granted is true', () => {
    const record = createRecord('m1', 'grant', 'newsletter', T0);
    const state = applyRecord(initState(), record);
    expect(state.granted).toBe(true);
    expect(state.records).toHaveLength(1);
    expect(state.records[0]?.action).toBe('grant');
  });

  it('revoke without a grant is rejected', () => {
    const record = createRecord('m1', 'revoke', 'newsletter', T0);
    expect(() => applyRecord(initState(), record)).toThrow(Error);
  });

  it('revoke after grant is OK and granted becomes false', () => {
    const revoke = createRecord('m1', 'revoke', 'newsletter', T1);
    const state = applyRecord(grantedState(), revoke);
    expect(state.granted).toBe(false);
    expect(state.records).toHaveLength(2);
  });

  it('regrant after revoke is OK', () => {
    const revoke = createRecord('m1', 'revoke', 'newsletter', T1);
    const revoked = applyRecord(grantedState(), revoke);
    const regrant = createRecord('m1', 'regrant', 'newsletter', T2);
    const state = applyRecord(revoked, regrant);
    expect(state.granted).toBe(true);
    expect(state.records).toHaveLength(3);
  });

  it('a 281-character note is rejected', () => {
    const note = 'a'.repeat(281);
    expect(() => createRecord('m1', 'grant', 'newsletter', T0, note)).toThrow(
      Error,
    );
  });

  it('two records with the same timestamp are rejected (monotonic)', () => {
    const revoke = createRecord('m1', 'revoke', 'newsletter', T0);
    expect(() => applyRecord(grantedState(), revoke)).toThrow(/monotonic/);
  });

  describe('ConsentLedgerError (S-06e AC3)', () => {
    it('revoke without a recorded grant throws ConsentLedgerError', () => {
      const record = createRecord('m1', 'revoke', 'newsletter', T0);
      try {
        applyRecord(initState(), record);
        expect.unreachable('applyRecord must throw ConsentLedgerError');
      } catch (e) {
        expect(e).toBeInstanceOf(ConsentLedgerError);
        expect((e as Error).name).toBe('ConsentLedgerError');
      }
    });

    it('regrant while granted throws ConsentLedgerError', () => {
      const record = createRecord('m1', 'regrant', 'newsletter', T1);
      try {
        applyRecord(grantedState(), record);
        expect.unreachable('applyRecord must throw ConsentLedgerError');
      } catch (e) {
        expect(e).toBeInstanceOf(ConsentLedgerError);
        expect((e as Error).name).toBe('ConsentLedgerError');
      }
    });

    it('a non-monotonic timestamp throws ConsentLedgerError', () => {
      const revoke = createRecord('m1', 'revoke', 'newsletter', T0);
      try {
        applyRecord(grantedState(), revoke);
        expect.unreachable('applyRecord must throw ConsentLedgerError');
      } catch (e) {
        expect(e).toBeInstanceOf(ConsentLedgerError);
        expect((e as Error).name).toBe('ConsentLedgerError');
      }
    });
  });
});
