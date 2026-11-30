// Full delegation to the merged parser-stat-cal module: CHALLENGED DISPROVEN PROVEN enum plus intact raw, 4 official calendars plus extensions, intact PHRASE.
// FROM-TO and BET-AND are kept as two different semantics; HEBREW and ADR dates are not normalized.
import { parseFamcStat, parseCalendarDate } from './parser-stat-cal';

export function famcStatPayload(raw: string) {
  return parseFamcStat(raw);
}

export function dateCalPayload(raw: string) {
  return parseCalendarDate(raw);
}
