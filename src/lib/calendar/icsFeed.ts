// v394 family calendar ICS feed (phase 1): a pure ICS generator (RFC 5545).
//
// PURE: no I/O, no system clock (now is injected), no dependency.
// Consumer: the /api/v1/trees/:treeId/calendar.ics route, which assembles entries
// from computeNextAnniversaries (the caller decides the 2-year horizon via the
// day window width; the effective haul date comes from the haulOverrideDate helper
// effectiveHaulDate in this module). UID is built deterministically per kind+refId
// so calendar clients update the same event across feed refreshes
// instead of duplicating it.
//
// Format rules under test: text value escaping (RFC 5545 3.3.11),
// line folding at 75 octets max (RFC 5545 3.1), VALUE=DATE all-day,
// and DTSTAMP in UTC from the injected now.

export interface IcsEntry {
  /** 'birthday' | 'wedding' | 'haul', mapped to a label via labels. */
  kind: string;
  /** Stable identity: a member or a couple (same as the reminders refId). */
  refId: string;
  /** Display name, already final from the anniversaries module. */
  displayName: string;
  /** Source date YYYY-MM-DD, calendar-valid (from the strict parser). */
  date: string;
  /** The next anniversary date YYYY-MM-DD (compute result). */
  nextDate: string;
  /** Whole years reached (age / years married / years since death). */
  yearsCompleted: number;
}

/**
 * The effective haul date of a deceased member: the family's haulOverrideDate
 * takes priority, falling back to deathDate when the override is empty or an empty string.
 * Used by the caller when assembling kind 'haul' items before compute.
 */
export function effectiveHaulDate(
  deathDate: string | null | undefined,
  haulOverrideDate: string | null | undefined,
): string | null {
  const override = typeof haulOverrideDate === 'string' ? haulOverrideDate.trim() : '';
  if (override.length > 0) return override;
  const death = typeof deathDate === 'string' ? deathDate.trim() : '';
  return death.length > 0 ? death : null;
}

/** One annual reminder becomes one all-day VEVENT on nextDate. */
function vevent(entry: IcsEntry, labels: Record<string, string>, dtstamp: string): string[] {
  const uid = `stg-${entry.kind}-${entry.refId}@stemmagraph`;
  const label = labels[entry.kind] ?? entry.kind;
  const years = entry.yearsCompleted > 0 ? ` (${entry.yearsCompleted})` : '';
  const summary = `${label}: ${entry.displayName}${years}`;
  const ymd = entry.nextDate.replace(/-/g, '');
  return [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtstamp}`,
    `DTSTART;VALUE=DATE:${ymd}`,
    `DTEND;VALUE=DATE:${nextDay(ymd)}`,
    `SUMMARY:${escapeText(summary)}`,
    'TRANSP:TRANSPARENT',
    'END:VEVENT',
  ];
}

/** YYYYMMDD to the following YYYYMMDD (pure calendar, enough for all-day events). */
function nextDay(ymd: string): string {
  const y = Number(ymd.slice(0, 4));
  const m = Number(ymd.slice(4, 6));
  const d = Number(ymd.slice(6, 8));
  const len = [31, (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] ?? 31;
  if (d < len) return `${ymd.slice(0, 6)}${String(d + 1).padStart(2, '0')}`;
  const nm = m === 12 ? 1 : m + 1;
  const ny = m === 12 ? y + 1 : y;
  return `${String(ny).padStart(4, '0')}${String(nm).padStart(2, '0')}01`;
}

/** RFC 5545 3.3.11 text value escaping: backslash, semicolon, comma, newline. */
function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/**
 * Fold one content line at 75 octets per line max (RFC 5545 3.1):
 * continuations start with a single space. UTF-8 safe: never splits the middle octet of a
 * multibyte character (cuts at code point boundaries under the octet budget).
 */
function foldLine(line: string): string[] {
  const budget = 75;
  const out: string[] = [];
  let rest = line;
  let first = true;
  while (octets(rest) > budget) {
    const limit = first ? budget : budget - 1;
    const cut = cutAt(rest, limit);
    out.push(rest.slice(0, cut));
    rest = ` ${rest.slice(cut)}`;
    first = false;
  }
  out.push(rest);
  return out;
}

function octets(s: string): number {
  return Buffer.byteLength(s, 'utf8');
}

/** Cut at the last character index whose octets all fit within the limit. */
function cutAt(s: string, limit: number): number {
  let bytes = 0;
  let idx = 0;
  for (const ch of s) {
    const b = octets(ch);
    if (bytes + b > limit) break;
    bytes += b;
    idx += ch.length;
  }
  return idx;
}

/** DTSTAMP in the RFC 5545 basic UTC format from the injected Date. */
export function icsDtstamp(now: Date): string {
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${now.getUTCFullYear()}${p(now.getUTCMonth() + 1)}${p(now.getUTCDate())}T${p(now.getUTCHours())}${p(now.getUTCMinutes())}${p(now.getUTCSeconds())}Z`;
}

/**
 * Assemble a full VCALENDAR document from computeNextAnniversaries entries.
 * Deterministic over entries + now: input order is preserved
 * (compute has already sorted by daysUntil).
 */
export function buildIcsFeed(
  entries: IcsEntry[],
  options: { labels: Record<string, string>; now?: Date; name?: string },
): string {
  const now = options.now ?? new Date();
  const dtstamp = icsDtstamp(now);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Stemmagraph//Family Calendar v394//ID',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];
  if (options.name) {
    lines.push(`X-WR-CALNAME:${escapeText(options.name)}`);
  }
  for (const entry of entries) {
    lines.push(...vevent(entry, options.labels, dtstamp));
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).map((parts) => parts.join('\r\n')).join('\r\n') + '\r\n';
}
