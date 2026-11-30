export type DateSlashErrorCode = 'DATE_SLASH_NOTATION';

export interface DateSlashError {
  code: DateSlashErrorCode;
  message: string;
  offset: number;
  payload: string;
}

export function detectDateSlash(payload: string | undefined): DateSlashError | null {
  if (payload === undefined) return null;
  const idx = payload.indexOf('/');
  if (idx === -1) return null;
  return {
    code: 'DATE_SLASH_NOTATION',
    message: `DATE payload "${payload}" at offset ${idx} rejected: slash-year notation was removed in GEDCOM 7, use the PHRASE substructure.`,
    offset: idx,
    payload,
  };
}
