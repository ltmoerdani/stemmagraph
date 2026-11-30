import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// PWA configuration characterization in vite.config.ts. The file is read as
// text from disk (without import) so no path side effects fire during testing.

const CONFIG_PATH = fileURLToPath(
  new URL('../../vite.config.ts', import.meta.url),
);

let raw = '';
let code = '';
let pwaBlock = '';

function stripLineComments(text: string): string {
  return text.replace(/^\s*\/\/.*$/gm, '');
}

function extractPwaBlock(text: string): string {
  const start = text.indexOf('VitePWA({');
  if (start === -1) return '';
  let depth = 0;
  for (let i = start + 'VitePWA('.length; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') depth++;
    if (ch === '}') {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return '';
}

function globExtensions(block: string): string[] {
  const arr = /globPatterns:\s*\[([^\]]*)\]/.exec(block);
  if (!arr) return [];
  const braces = /\{([^}]*)\}/.exec(arr[1]);
  if (!braces) return [];
  return braces[1].split(',').map((s) => s.trim());
}

describe('PWA offline fallback: vite.config.ts characterization', () => {
  beforeAll(async () => {
    raw = await readFile(CONFIG_PATH, 'utf8');
    code = stripLineComments(raw);
    pwaBlock = extractPwaBlock(code);
  });

  it('VitePWA block is found in the config', () => {
    expect(pwaBlock.length).toBeGreaterThan(0);
    expect(pwaBlock).toContain('workbox');
    expect(pwaBlock).toContain('manifest');
  });

  it("navigateFallback is '/index.html' (offline appshell)", () => {
    expect(pwaBlock).toMatch(/navigateFallback:\s*'\/index\.html'/);
  });

  it('maximumFileSizeToCacheInBytes is 3 * 1024 * 1024 (3145728)', () => {
    const m = /maximumFileSizeToCacheInBytes:\s*([^,\n]+),?/.exec(pwaBlock);
    expect(m).not.toBeNull();
    const expr = (m as RegExpExecArray)[1].replace(/\s+/g, '');
    expect(expr).toBe('3*1024*1024');
    expect(3 * 1024 * 1024).toBe(3145728);
  });

  it('the comment explains the 3 MB precache limit reason (main bundle 2.7 MB)', () => {
    expect(raw).toMatch(/main build bundle is[^\n]*2\.7 MB[^\n]*precache limit/);
  });

  it('globPatterns contains five extensions js,css,html,svg,woff2', () => {
    expect(pwaBlock).toContain("'**/*.{js,css,html,svg,woff2}'");
    const exts = globExtensions(pwaBlock);
    expect(exts).toEqual(['js', 'css', 'html', 'svg', 'woff2']);
  });

  it('manifest contains the correct name, display, and theme_color', () => {
    expect(pwaBlock).toMatch(/name:\s*'Stemmagraph'/);
    expect(pwaBlock).toMatch(/display:\s*'standalone'/);
    expect(pwaBlock).toMatch(/theme_color:\s*'#16a34a'/);
  });

  it('manifest theme_color is consistent with the index.html meta theme-color', async () => {
    const html = await readFile(
      fileURLToPath(new URL('../../index.html', import.meta.url)),
      'utf8',
    );
    const meta = /<meta\s+name="theme-color"\s+content="([^"]+)"/.exec(html);
    expect(meta).not.toBeNull();
    expect((meta as RegExpExecArray)[1]).toBe('#16a34a');
  });

  it("registerType is 'autoUpdate' (automatic SW update)", () => {
    expect(pwaBlock).toMatch(/registerType:\s*'autoUpdate'/);
  });

  it('includeAssets contains favicon.svg', () => {
    expect(pwaBlock).toMatch(/includeAssets:\s*\[[^\]]*'favicon\.svg'[^\]]*\]/);
  });

  it('offline appshell-only policy: the comment rejects caching API responses and globPatterns has no json', () => {
    expect(raw).toContain('service worker does not cache API responses');
    const exts = globExtensions(pwaBlock);
    expect(exts.length).toBeGreaterThan(0);
    expect(exts).not.toContain('json');
  });

  it('no navigateFallbackDenylist blocks the SPA navigation fallback', () => {
    expect(pwaBlock).not.toContain('navigateFallbackDenylist');
    expect(pwaBlock).not.toMatch(/Denylist[^\n]*index\.html/);
  });
});
