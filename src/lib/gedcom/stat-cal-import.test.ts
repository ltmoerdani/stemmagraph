import { describe, expect, it } from 'vitest';
import { dateCalPayload, famcStatPayload } from './stat-cal-import';

describe('famcStatPayload', () => {
  it('recognizes CHALLENGED as an enum', () => {
    expect(famcStatPayload('CHALLENGED')).toEqual({ kind: 'enum', value: 'CHALLENGED' });
  });

  it('recognizes DISPROVEN as an enum', () => {
    expect(famcStatPayload('DISPROVEN')).toEqual({ kind: 'enum', value: 'DISPROVEN' });
  });

  it('recognizes PROVEN as an enum', () => {
    expect(famcStatPayload('PROVEN')).toEqual({ kind: 'enum', value: 'PROVEN' });
  });

  it('an underscore extension is returned raw and intact, without normalization', () => {
    expect(famcStatPayload('_custom_stat')).toEqual({ kind: 'raw', value: '_custom_stat' });
  });
});

describe('dateCalPayload', () => {
  it('GREGORIAN tag is detected', () => {
    const result = dateCalPayload('@#DGREGORIAN@ 15 APR 1900');
    expect(result.calendarTag).toBe('GREGORIAN');
    expect(result.dateString).toBe('15 APR 1900');
    expect(result.rangeType).toBe('EXACT');
  });

  it('a HEBREW tag is detected without conversion', () => {
    const result = dateCalPayload('@#DHEBREW@ 1 TSH 5760');
    expect(result.calendarTag).toBe('HEBREW');
    expect(result.dateString).toBe('1 TSH 5760');
    expect(result.rangeType).toBe('EXACT');
  });

  it('PHRASE is kept intact', () => {
    const result = dateCalPayload('25 MAR 1732 (PHRASE: Old Style 14 MAR 1731/32)');
    expect(result.phrase).toBe('Old Style 14 MAR 1731/32');
    expect(result.dateString).toBe('25 MAR 1732');
    expect(result.raw).toBe('25 MAR 1732 (PHRASE: Old Style 14 MAR 1731/32)');
  });

  it('a malformed payload is safe without throwing', () => {
    expect(() => dateCalPayload('@#D@@ ((bogus')).not.toThrow();
    expect(() => dateCalPayload('')).not.toThrow();
    const result = dateCalPayload('@#D@@ ((bogus');
    expect(result.raw).toBe('@#D@@ ((bogus');
    expect(result.dateString).toBe('@#D@@ ((bogus');
    expect(result.rangeType).toBe('EXACT');
  });
});
