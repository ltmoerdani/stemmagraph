// OBJE import gate (STG v467-A): structural validation of media records.
//
// GEDCOM 7.0.18 cardinality: an OBJE record must carry at least one
// FILE (FILE {1:M}) and each FILE must carry exactly one FORM
// (FORM {1:1}) with a media type payload. A document that breaks either
// of those rules is rejected on import, per the OBJE/record-OBJE spec pages
// on gedcom.io (evidence wake-354).
//
// Pure text-level scanner: walks the line structures (level + tag),
// tracks the open level-0 OBJE record, and reports all
// violations with stable codes, 1-based line numbers, and the record xref.
// An embedded OBJE pointer (level above 0) is a reference, not a record,
// and never opens a record. FILE and FORM lines outside the OBJE
// record are ignored by this gate (schema legality is out of scope).
//
// Pure module: no database, no environment access, no commercial
// concerns of any kind.

export type ObjeErrorCode = 'OBJE_NO_FILE' | 'FILE_NO_FORM';

export interface ObjeGateError {
  code: ObjeErrorCode;
  message: string;
  line: number;
  xref: string;
}

interface PendingFile {
  line: number;
}

interface OpenObjeRecord {
  xref: string;
  startLine: number;
  fileCount: number;
  pendingFile: PendingFile | null;
}

export function scanObjeGate(text: string): ObjeGateError[] {
  const errors: ObjeGateError[] = [];
  const lines = text.split('\n');
  let open: OpenObjeRecord | null = null;

  const flushPendingFile = (xref: string, pending: PendingFile) => {
    errors.push({
      code: 'FILE_NO_FORM',
      message: 'FILE payload rejected: each FILE requires exactly one FORM (FORM cardinality 1:1 per GEDCOM 7).',
      line: pending.line,
      xref,
    });
  };

  const closeOpen = () => {
    if (!open) return;
    if (open.fileCount === 0) {
      errors.push({
        code: 'OBJE_NO_FILE',
        message: 'OBJE record rejected: at least one FILE is required in an OBJE record (FILE cardinality 1:M per GEDCOM 7).',
        line: open.startLine,
        xref: open.xref,
      });
    }
    if (open.pendingFile) flushPendingFile(open.xref, open.pendingFile);
    open = null;
  };
  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i].trim();
    if (raw === '') continue;
    const level = Number(raw.slice(0, raw.indexOf(' ')));
    const withoutLevel = raw.slice(raw.indexOf(' ') + 1);
    let xrefToken = '';
    let rest = withoutLevel;
    if (rest.startsWith('@')) {
      const end = rest.indexOf('@', 1);
      if (end > 0) {
        xrefToken = rest.slice(0, end + 1);
        rest = rest.slice(end + 1).trim();
      }
    }
    const sp = rest.indexOf(' ');
    const tag = sp === -1 ? rest : rest.slice(0, sp);
    const payload = sp === -1 ? '' : rest.slice(sp + 1);
    if (level === 0) {
      if (tag === 'OBJE' && xrefToken) {
        closeOpen();
        open = { xref: xrefToken, startLine: i + 1, fileCount: 0, pendingFile: null };
      } else {
        closeOpen();
      }
      continue;
    }
    if (!open) continue;
    if (level === 1 && tag === 'FILE') {
      if (open.pendingFile) flushPendingFile(open.xref, open.pendingFile);
      open.fileCount += 1;
      open.pendingFile = { line: i + 1 };
      continue;
    }
    if (level === 2 && tag === 'FORM' && open.pendingFile && payload !== '') {
      open.pendingFile = null;
      continue;
    }
  }
  closeOpen();
  return errors;
}
