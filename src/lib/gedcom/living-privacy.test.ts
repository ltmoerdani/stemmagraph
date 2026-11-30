import { describe, expect, it } from 'vitest';
import {
  resolveInitialPrivacyStatus,
  type LivingPrivacyInput,
} from './living-privacy';

describe('resolveInitialPrivacyStatus', () => {
  it('explicit privacyStatus shared wins and stays intact', () => {
    const input: LivingPrivacyInput = {
      privacyStatus: 'shared',
      livingSuggested: false,
    };
    expect(resolveInitialPrivacyStatus(input)).toBe('shared');
  });

  it('explicit privacyStatus private wins and stays intact', () => {
    const input: LivingPrivacyInput = {
      privacyStatus: 'private',
      livingSuggested: false,
    };
    expect(resolveInitialPrivacyStatus(input)).toBe('private');
  });

  it('conflict: explicit shared still wins even when livingSuggested is true', () => {
    const input: LivingPrivacyInput = {
      privacyStatus: 'shared',
      livingSuggested: true,
    };
    expect(resolveInitialPrivacyStatus(input)).toBe('shared');
  });

  it('conflict: explicit private still wins even when livingSuggested is false', () => {
    const input: LivingPrivacyInput = {
      privacyStatus: 'private',
      livingSuggested: true,
    };
    expect(resolveInitialPrivacyStatus(input)).toBe('private');
  });

  it('empty privacyStatus plus livingSuggested true becomes private (living safe default)', () => {
    const input: LivingPrivacyInput = { livingSuggested: true };
    expect(resolveInitialPrivacyStatus(input)).toBe('private');
  });

  it('empty privacyStatus plus livingSuggested false yields undefined', () => {
    const input: LivingPrivacyInput = { livingSuggested: false };
    expect(resolveInitialPrivacyStatus(input)).toBeUndefined();
  });

  it('empty privacyStatus plus empty livingSuggested yields undefined', () => {
    const input: LivingPrivacyInput = {};
    expect(resolveInitialPrivacyStatus(input)).toBeUndefined();
  });

  it('an empty privacyStatus string from a runtime caller counts as empty, livingSuggested still works', () => {
    // The LivingPrivacyInput type does not allow an empty string, but a plain
    // JavaScript caller may still send one. Runtime behaviour must be safe.
    const input = {
      privacyStatus: '',
      livingSuggested: true,
    } as unknown as LivingPrivacyInput;
    expect(resolveInitialPrivacyStatus(input)).toBe('private');
  });

  it('an empty privacyStatus string without other signals yields undefined', () => {
    const input = {
      privacyStatus: '',
    } as unknown as LivingPrivacyInput;
    expect(resolveInitialPrivacyStatus(input)).toBeUndefined();
  });

  it('real case: GEDCOM without a DEAT tag, assessImportPrivacy marks livingSuggested true, plan without privacyStatus', () => {
    const input: LivingPrivacyInput = { livingSuggested: true };
    expect(resolveInitialPrivacyStatus(input)).toBe('private');
  });

  it('real case: individual with a death record, livingSuggested false, leave NULL for the export gate', () => {
    const input: LivingPrivacyInput = { livingSuggested: false };
    expect(resolveInitialPrivacyStatus(input)).toBeUndefined();
  });

  it('real case: the import plan carries privacyStatus private for a protected child, that value is used whatever the living signal', () => {
    const input: LivingPrivacyInput = {
      privacyStatus: 'private',
      livingSuggested: true,
    };
    expect(resolveInitialPrivacyStatus(input)).toBe('private');
  });
});
