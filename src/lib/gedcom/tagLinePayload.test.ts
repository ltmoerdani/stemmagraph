import { describe, it, expect } from 'vitest';
import {
  parseTagLine,
  formatTagLine,
  parseGedcomDocument,
} from './tagLinePayload';

/**
 * Fails hard when parse returns null. Vitest 4 does not export the
 * `fail` helper and this config does not use globals, so a local helper
 * replaces the use of `fail()` below.
 */
function fail(): never {
  throw new Error('parseTagLine mengembalikan null tak terduga');
}

describe('tagLinePayload: empty payload and space delimiter (STG v465 unit B)', () => {
  it("the line '1 SOUR' without a payload is valid with payload undefined", () => {
    const parsed = parseTagLine('1 SOUR');
    expect(parsed).not.toBeNull();
    expect(parsed?.level).toBe(1);
    expect(parsed?.tag).toBe('SOUR');
    expect(parsed?.payload).toBeUndefined();
  });

  it("the line '1 SOUR  ' with trailing spaces is a delimiter plus an empty payload", () => {
    const parsed = parseTagLine('1 SOUR  ');
    expect(parsed).not.toBeNull();
    expect(parsed?.level).toBe(1);
    expect(parsed?.tag).toBe('SOUR');
    expect(parsed?.payload).toBeUndefined();
  });

  it("line '1  SOUR' with double spaces is lenient, coalesced into one delimiter", () => {
    const parsed = parseTagLine('1  SOUR');
    expect(parsed).not.toBeNull();
    expect(parsed?.level).toBe(1);
    expect(parsed?.tag).toBe('SOUR');
    expect(parsed?.payload).toBeUndefined();
  });

  it('spaces inside the payload are kept, only the delimiter coalesces', () => {
    const parsed = parseTagLine('1 NOTE  dua  spasi');
    expect(parsed).not.toBeNull();
    expect(parsed?.tag).toBe('NOTE');
    expect(parsed?.payload).toBe('dua  spasi');
  });

  it('a level-only line without a tag returns null, no error', () => {
    expect(parseTagLine('1')).toBeNull();
    expect(parseTagLine('bukan baris gedcom')).toBeNull();
    expect(parseTagLine('')).toBeNull();
  });

  it('a tag-line round trip without a payload does not break the structure', () => {
    expect(formatTagLine(parseTagLine('1 SOUR') ?? fail())).toBe('1 SOUR');
    expect(formatTagLine(parseTagLine('1 SOUR  ') ?? fail())).toBe('1 SOUR');
    expect(formatTagLine(parseTagLine('1  SOUR') ?? fail())).toBe('1 SOUR');
    expect(formatTagLine(parseTagLine('0 @I1@ INDI') ?? fail())).toBe(
      '0 @I1@ INDI',
    );
  });

  it('regression: small HEAD + one individual + TRLR document round-trips identically', () => {
    const doc = [
      '0 HEAD',
      '1 SOUR',
      '2 NAME test',
      '0 @I1@ INDI',
      '1 NAME /Test/',
      '1 SEX M',
      '0 TRLR',
    ].join('\n');
    const parsed = parseGedcomDocument(doc);
    expect(parsed).toHaveLength(7);
    expect(parsed[0]).toEqual({
      level: 0,
      xref: undefined,
      tag: 'HEAD',
      payload: undefined,
    });
    expect(parsed[1]?.tag).toBe('SOUR');
    expect(parsed[1]?.payload).toBeUndefined();
    expect(parsed[2]?.payload).toBe('test');
    expect(parsed[3]).toEqual({
      level: 0,
      xref: 'I1',
      tag: 'INDI',
      payload: undefined,
    });
    const exported = parsed.map(formatTagLine).join('\n');
    expect(exported).toBe(doc);
  });
});
