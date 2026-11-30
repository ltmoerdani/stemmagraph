import { describe, it, expect } from 'vitest';
import { assessImportPrivacy } from './importPrivacyGate';

describe('assessImportPrivacy', () => {
  it('case 1: DEAT present (string) means not living', () => {
    const result = assessImportPrivacy({ id: 'I1', deathDate: '1902-03-10' });
    expect(result).toEqual({ id: 'I1', livingSuggested: false });
  });

  it('case 2: DEAT present (object) means not living', () => {
    const result = assessImportPrivacy({ id: 'I2', deathDate: { date: '1950-01-01' } });
    expect(result.livingSuggested).toBe(false);
  });

  it('case 3: empty birthDate (undefined) without DEAT means living true', () => {
    const result = assessImportPrivacy({ id: 'I3' });
    expect(result).toEqual({ id: 'I3', livingSuggested: true });
  });

  it('case 4: birthDate null without DEAT means living true (safe default)', () => {
    const result = assessImportPrivacy({ id: 'I4', birthDate: null });
    expect(result.livingSuggested).toBe(true);
  });

  it('case 5: an old birthDate without DEAT stays living, no age reasoning', () => {
    const result = assessImportPrivacy({ id: 'I5', birthDate: '1820-05-01' });
    expect(result.livingSuggested).toBe(true);
  });

  it('case 6: a modern birthDate without DEAT stays living', () => {
    const result = assessImportPrivacy({ id: 'I6', birthDate: '1995-11-20' });
    expect(result.livingSuggested).toBe(true);
  });

  it('case 7: the living true override param wins over DEAT', () => {
    const result = assessImportPrivacy(
      { id: 'I7', deathDate: '1888-08-08' },
      { livingOverride: true },
    );
    expect(result.livingSuggested).toBe(true);
  });

  it('case 8: the override param living false forces not living', () => {
    const result = assessImportPrivacy(
      { id: 'I8' },
      { livingOverride: false },
    );
    expect(result.livingSuggested).toBe(false);
  });

  it('case 9: a mixed batch yields a per-individual assessment', () => {
    const batch = [
      { id: 'B1', deathDate: '1931-02-02' },
      { id: 'B2' },
      { id: 'B3', birthDate: '1970-01-01' },
    ];
    const results = batch.map((individual) => assessImportPrivacy(individual));
    expect(results).toEqual([
      { id: 'B1', livingSuggested: false },
      { id: 'B2', livingSuggested: true },
      { id: 'B3', livingSuggested: true },
    ]);
  });

  it('case 10: RESN CONFIDENTIAL passes through intact, input not mutated', () => {
    const individual = { id: 'I10', resn: 'CONFIDENTIAL' };
    const result = assessImportPrivacy(individual);
    expect(result).toEqual({ id: 'I10', livingSuggested: true });
    expect(individual.resn).toBe('CONFIDENTIAL');
  });

  it('case 11: RESN PRIVACY and LOCKED pass through intact, assessment normal', () => {
    const privacy = assessImportPrivacy({ id: 'I11a', resn: 'PRIVACY', deathDate: '1940-04-04' });
    const locked = assessImportPrivacy({ id: 'I11b', resn: 'LOCKED' });
    expect(privacy).toEqual({ id: 'I11a', livingSuggested: false });
    expect(locked).toEqual({ id: 'I11b', livingSuggested: true });
  });

  it('case 12: unique ids are preserved as-is in the result', () => {
    const result = assessImportPrivacy({ id: '@I1234567@', deathDate: '1900-01-01' });
    expect(result.id).toBe('@I1234567@');
  });

  it('case 13: deterministic round trip, two calls yield identical results', () => {
    const individual = { id: 'I13', birthDate: '1960-06-06', resn: 'PRIVACY' };
    const first = assessImportPrivacy(individual);
    const second = assessImportPrivacy(individual);
    expect(first).toEqual(second);
    expect(first).toEqual({ id: 'I13', livingSuggested: true });
  });

  it('case 14: an empty deathDate string counts as absent, living true', () => {
    const result = assessImportPrivacy({ id: 'I14', deathDate: '', birthDate: '1980-02-02' });
    expect(result.livingSuggested).toBe(true);
  });
});
