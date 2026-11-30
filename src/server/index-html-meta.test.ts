/**
 * Dedicated v396 AC2 tests: the no-referrer meta tag in the root index.html.
 *
 * The Referrer-Policy header covers ICS API responses (AC1); this meta tag is
 * the second layer for the SPA document itself so the address-bar URL is not
 * sent as Referer when the browser loads external resources.
 *
 * Read as a plain file (not a DOM parse) because the suite runs in the node
 * environment; string assertions are enough to lock the meta contract.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const INDEX_HTML = fileURLToPath(new URL('../../index.html', import.meta.url));
const META = '<meta name="referrer" content="no-referrer" />';

describe('index.html meta referrer (v396 AC2)', () => {
  const html = readFileSync(INDEX_HTML, 'utf-8');

  it('contains exactly meta name=referrer content=no-referrer', () => {
    expect(html).toContain(META);
  });

  it('the meta tag is inside head, not outside head', () => {
    const headOpen = html.indexOf('<head>');
    const headClose = html.indexOf('</head>');
    const metaIdx = html.indexOf(META);
    expect(headOpen).toBeGreaterThanOrEqual(0);
    expect(headClose).toBeGreaterThan(headOpen);
    expect(metaIdx).toBeGreaterThan(headOpen);
    expect(metaIdx).toBeLessThan(headClose);
  });
});
