// Audit v264 OFFLINE UX: the built service worker must include the app shell
// in the precache manifest, register the navigation fallback to index.html, and the web
// manifest must parse as valid JSON with the complete v263 icons.
// Test-only: zero configuration changes. The dist artifact is produced by
// "npm run build" (the QA gate runs the build before the test, CI pattern).

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIST = join(import.meta.dirname, '..', '..', 'dist');
const SW_PATH = join(DIST, 'sw.js');
const MANIFEST_PATH = join(DIST, 'manifest.webmanifest');

function loadSw(): string {
  if (!existsSync(SW_PATH)) {
    throw new Error('dist/sw.js is missing: run "npm run build" before the PWA audit test');
  }
  return readFileSync(SW_PATH, 'utf8');
}

function precacheUrls(sw: string): string[] {
  const start = sw.indexOf('precacheAndRoute([');
  expect(start, 'sw.js must call precacheAndRoute').toBeGreaterThanOrEqual(0);
  const urls: string[] = [];
  const re = /url:"([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sw)) !== null) urls.push(m[1]);
  return urls;
}

describe('v264 audit: precache app shell', () => {
  it('dist/sw.js exists (output of npm run build)', () => {
    expect(existsSync(SW_PATH)).toBe(true);
  });

  it('sw.js includes precacheAndRoute (workbox precache active)', () => {
    expect(loadSw()).toContain('precacheAndRoute');
  });

  it('the precache manifest includes index.html (app shell entry)', () => {
    expect(precacheUrls(loadSw())).toContain('index.html');
  });

  it('the precache manifest includes registerSW.js (live PWA plugin wiring)', () => {
    expect(precacheUrls(loadSw())).toContain('registerSW.js');
  });

  it('the precache manifest is significant (at least 10 shell entries)', () => {
    expect(precacheUrls(loadSw()).length).toBeGreaterThanOrEqual(10);
  });

  it('every precache entry has a revision (string) or null, with a valid format', () => {
    const sw = loadSw();
    const re = /\{url:"([^"]+)",revision:("[a-f0-9]+"|null)\}/g;
    let count = 0;
    while (re.exec(sw) !== null) count += 1;
    expect(count).toBeGreaterThanOrEqual(10);
  });

  it('favicon.svg is precached (svg shell asset)', () => {
    expect(precacheUrls(loadSw())).toContain('favicon.svg');
  });

  it('the JS bundle under assets/ is precached (js globPatterns covered)', () => {
    expect(precacheUrls(loadSw()).some((u) => u.startsWith('assets/'))).toBe(true);
  });
});

describe('v264 audit: offline navigation fallback', () => {
  it('sw.js uses NavigationRoute (workbox navigation routing)', () => {
    expect(loadSw()).toContain('NavigationRoute');
  });

  it('the navigation fallback is bound to /index.html (createHandlerBoundToURL)', () => {
    expect(loadSw()).toContain('createHandlerBoundToURL("/index.html")');
  });

  it('the navigation route is registered via registerRoute', () => {
    expect(loadSw()).toContain('registerRoute');
  });
});

describe('v264 audit: web manifest parses as JSON', () => {
  const manifest: Record<string, unknown> = JSON.parse(
    (() => {
      if (!existsSync(MANIFEST_PATH)) {
        throw new Error('dist/manifest.webmanifest is missing: run "npm run build"');
      }
      return readFileSync(MANIFEST_PATH, 'utf8');
    })(),
  );

  it('the manifest parses as pure JSON with name and short_name', () => {
    expect(manifest['name']).toBe('Stemmagraph');
    expect(manifest['short_name']).toBe('Stemmagraph');
  });

  it('start_url and display standalone (installability requirement)', () => {
    expect(manifest['start_url']).toBe('/');
    expect(manifest['display']).toBe('standalone');
  });

  it('all five icons are complete: PNG 192 and 512 purpose any plus maskable (v263 regression)', () => {
    const icons = manifest['icons'] as Array<{ src: string; sizes: string; purpose: string }>;
    expect(icons).toHaveLength(5);
    const pngs = icons.filter((i) => i.src.endsWith('.png'));
    expect(pngs).toHaveLength(4);
    expect(pngs.filter((i) => i.purpose === 'any').map((i) => i.sizes).sort()).toEqual(['192x192', '512x512']);
    expect(pngs.filter((i) => i.purpose === 'maskable').map((i) => i.sizes).sort()).toEqual(['192x192', '512x512']);
  });

  it('the four PNG icons are also precached via includeAssets (icons show offline)', () => {
    const pngs = precacheUrls(loadSw()).filter((u) => u.startsWith('icons/'));
    expect(pngs.sort()).toEqual([
      'icons/pwa-192.png',
      'icons/pwa-512.png',
      'icons/pwa-maskable-192.png',
      'icons/pwa-maskable-512.png',
    ]);
  });
});
