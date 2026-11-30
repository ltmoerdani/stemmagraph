import { describe, expect, it } from 'vitest';
import { parseCalendarDate, parseFamcStat } from './parser-stat-cal';

describe('parseFamcStat', () => {
  it('accepts CHALLENGED as an enum', () => {
    expect(parseFamcStat('CHALLENGED')).toEqual({ kind: 'enum', value: 'CHALLENGED' });
  });

  it('accepts DISPROVEN as an enum', () => {
    expect(parseFamcStat('DISPROVEN')).toEqual({ kind: 'enum', value: 'DISPROVEN' });
  });

  it('accepts PROVEN as an enum', () => {
    expect(parseFamcStat('PROVEN')).toEqual({ kind: 'enum', value: 'PROVEN' });
  });

  it('an underscore extension is returned raw and intact, without normalization', () => {
    expect(parseFamcStat('_CUSTOM_STAT')).toEqual({ kind: 'raw', value: '_CUSTOM_STAT' });
  });

  it('round trip: an enum value yields an identical payload', () => {
    const raw = 'PROVEN';
    const parsed = parseFamcStat(raw);
    expect(parsed.kind === 'enum' ? parsed.value : parsed.value).toBe(raw);
  });
});

describe('parseCalendarDate', () => {
  it('the GREGORIAN calendar is detected and binds to the date after it', () => {
    const result = parseCalendarDate('@#DGREGORIAN@ 15 APR 1900');
    expect(result.calendarTag).toBe('GREGORIAN');
    expect(result.dateString).toBe('15 APR 1900');
  });

  it('JULIAN calendar is detected', () => {
    const result = parseCalendarDate('@#DJULIAN@ 4 OCT 1582');
    expect(result.calendarTag).toBe('JULIAN');
    expect(result.dateString).toBe('4 OCT 1582');
  });

  it('FRENCH_R calendar is detected', () => {
    const result = parseCalendarDate('@#DFRENCH_R@ 12 VEND 3');
    expect(result.calendarTag).toBe('FRENCH_R');
    expect(result.dateString).toBe('12 VEND 3');
  });

  it('HEBREW calendar is detected', () => {
    const result = parseCalendarDate('@#DHEBREW@ 1 TSH 5760');
    expect(result.calendarTag).toBe('HEBREW');
    expect(result.dateString).toBe('1 TSH 5760');
  });

  it('an underscore extension calendar is detected without normalization', () => {
    const result = parseCalendarDate('@#D_CUSTOM@ 5 JAN 2000');
    expect(result.calendarTag).toBe('_CUSTOM');
    expect(result.dateString).toBe('5 JAN 2000');
  });

  it('dual date: PHRASE is kept intact and round-trips', () => {
    const raw = '@#DGREGORIAN@ 25 MAR 1732 (PHRASE: Old Style 14 MAR 1731/32)';
    const result = parseCalendarDate(raw);
    expect(result.calendarTag).toBe('GREGORIAN');
    expect(result.phrase).toBe('Old Style 14 MAR 1731/32');
    expect(result.dateString).toBe('25 MAR 1732');
    expect(result.raw).toBe(raw);
  });

  it('FROM-TO is parsed as a FROM-TO range', () => {
    const result = parseCalendarDate('FROM 1 JAN 1900 TO 31 DEC 1900');
    expect(result.rangeType).toBe('FROM-TO');
    expect(result.dateString).toBe('FROM 1 JAN 1900 TO 31 DEC 1900');
  });

  it('BET-AND is parsed as a BET-AND range, not confused with FROM-TO', () => {
    const result = parseCalendarDate('BET 1 JAN 1900 AND 30 JUN 1900');
    expect(result.rangeType).toBe('BET-AND');
    expect(result.rangeType).not.toBe('FROM-TO');
    expect(result.dateString).toBe('BET 1 JAN 1900 AND 30 JUN 1900');
  });

  it('HEBREW ADR is not normalized to ADS, the original value stays intact', () => {
    const raw = '@#DHEBREW@ 5 ADR 5700';
    const result = parseCalendarDate(raw);
    expect(result.calendarTag).toBe('HEBREW');
    expect(result.dateString).toContain('ADR');
    expect(result.dateString).not.toContain('ADS');
  });

  it('a malformed payload stays safe without throwing', () => {
    expect(() => parseCalendarDate('')).not.toThrow();
    expect(() => parseFamcStat('')).not.toThrow();
    const broken = parseCalendarDate('@#D@@@ ...');
    expect(broken.raw).toBe('@#D@@@ ...');
    expect(parseFamcStat('')).toEqual({ kind: 'raw', value: '' });
  });
});
