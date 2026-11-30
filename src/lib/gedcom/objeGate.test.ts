import { describe, it } from 'vitest';
import { scanObjeGate } from './objeGate';
import type { ObjeGateError } from './objeGate';

/**
 * Take the single error from the scan result. `errs.at(0)` is typed
 * `ObjeGateError | undefined` under noUncheckedIndexedAccess, so
 * the error count is checked here while also narrowing the type.
 */
function onlyError(errs: readonly ObjeGateError[]): ObjeGateError {
  if (errs.length !== 1) throw new Error(`expected exactly one error, got ${errs.length}`);
  const first = errs[0];
  if (first === undefined) throw new Error('expected exactly one error');
  return first;
}

const HEAD = "0 HEAD\n1 GEDC\n2 VERS 7.0\n2 FORM LINEAGE-LINKED\n1 CHAR UTF-8\n";
const TRLR = "0 TRLR\n";

describe("scanObjeGate STG v467-A import gate OBJE", () => {
  it('a valid FILE plus FORM case passes', () => {
    const doc = HEAD + '0 @O1@ OBJE\n1 FILE https://contoh.id/foto.jpg\n2 FORM jpg\n' + TRLR;
    const got = scanObjeGate(doc);
    if (got.length > 0) throw new Error('a valid document must pass');
  });
  it('case OBJE without FILE is rejected', () => {
    const doc = HEAD + '0 @O1@ OBJE\n1 TITL Tanpa File\n' + TRLR;
    const errs = scanObjeGate(doc);
    const e = onlyError(errs);
    if (e.code !== 'OBJE_NO_FILE') throw new Error('wrong code');
    if (e.line !== 6) throw new Error('wrong line');
    if (e.xref !== '@O1@') throw new Error('wrong xref');
  });
  it('case FILE without FORM is rejected', () => {
    const doc = HEAD + '0 @O1@ OBJE\n1 FILE https://contoh.id/foto.jpg\n' + TRLR;
    const errs = scanObjeGate(doc);
    const e = onlyError(errs);
    if (e.code !== 'FILE_NO_FORM') throw new Error('wrong code');
    if (e.line !== 7) throw new Error('wrong line');
    if (e.xref !== '@O1@') throw new Error('wrong xref');
  });
  it('case two FILE entries, one without FORM', () => {
    const doc = HEAD + '0 @O1@ OBJE\n1 FILE https://contoh.id/a.jpg\n2 FORM jpg\n1 FILE https://contoh.id/b.png\n' + TRLR;
    const errs = scanObjeGate(doc);
    const e = onlyError(errs);
    if (e.code !== 'FILE_NO_FORM') throw new Error('wrong code');
    if (e.line !== 9) throw new Error('wrong line for the second FILE');
  });
  it('case an embedded OBJE pointer does not open a record', () => {
    const doc = HEAD + '0 @I1@ INDI\n1 NAME A /B/\n1 OBJE @O1@\n' + TRLR;
    const got = scanObjeGate(doc);
    if (got.length > 0) throw new Error('an embedded pointer must pass');
  });

  it('FILE FORM outside an OBJE record is ignored', () => {
    const doc = HEAD + '0 @S1@ SOUR\n1 FILE tanpa konteks\n' + TRLR;
    const got = scanObjeGate(doc);
    if (got.length > 0) throw new Error('FILE outside OBJE must be ignored');
  });
  it('case alternating records with OBJE without FILE are still reported', () => {
    const doc = HEAD + '0 @O1@ OBJE\n1 TITL x\n0 @I1@ INDI\n1 NAME A /B/\n' + TRLR;
    const errs = scanObjeGate(doc);
    const e = onlyError(errs);
    if (e.code !== 'OBJE_NO_FILE') throw new Error('wrong code');
    if (e.line !== 6) throw new Error('wrong line');
    if (e.xref !== '@O1@') throw new Error('wrong xref');
  });
});
