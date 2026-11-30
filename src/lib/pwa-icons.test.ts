// v263 PWA ICONS guards: the four PNGs committed in public/icons must be
// valid PNGs (89504e47 signature), with IHDR dimensions of exactly 192 and 512, and
// each maskable variant must differ in bytes from its any counterpart. Cases that
// need the native binding skip cleanly when @resvg/resvg-js is not installed
// (optionalDependency, the og-raster.test.ts pattern).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const ICONS_DIR = join(import.meta.dirname, '..', '..', 'public', 'icons');
const ICON_FILES = [
  { file: 'pwa-192.png', size: 192 },
  { file: 'pwa-512.png', size: 512 },
  { file: 'pwa-maskable-192.png', size: 192 },
  { file: 'pwa-maskable-512.png', size: 512 },
] as const;

// Non-literal specifier: @resvg/resvg-js is an optionalDependency with no type
// declarations in this repo, so a static import would fail typecheck.
const RESVG_MODULE = '@resvg/resvg-js';

async function hasResvgBinding(): Promise<boolean> {
  try {
    await import(/* @vite-ignore */ RESVG_MODULE);
    return true;
  } catch {
    return false;
  }
}

const HAS_BINDING = await hasResvgBinding();

describe('committed PWA icons', () => {
  it.each(ICON_FILES)('$file has the 89504e47 PNG signature', ({ file }) => {
    const bytes = readFileSync(join(ICONS_DIR, file));
    expect(bytes.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
  });

  it.each(ICON_FILES)('$file has IHDR dimensions exactly matching the name', ({ file, size }) => {
    const bytes = readFileSync(join(ICONS_DIR, file));
    expect(bytes.subarray(12, 16).toString('ascii')).toBe('IHDR');
    expect(bytes.readUInt32BE(16)).toBe(size);
    expect(bytes.readUInt32BE(20)).toBe(size);
  });

  it('maskable 192 differs in bytes from its any variant', () => {
    const anyPng = readFileSync(join(ICONS_DIR, 'pwa-192.png'));
    const maskable = readFileSync(join(ICONS_DIR, 'pwa-maskable-192.png'));
    expect(maskable.equals(anyPng)).toBe(false);
  });

  it('maskable 512 differs in bytes from its any variant', () => {
    const anyPng = readFileSync(join(ICONS_DIR, 'pwa-512.png'));
    const maskable = readFileSync(join(ICONS_DIR, 'pwa-maskable-512.png'));
    expect(maskable.equals(anyPng)).toBe(false);
  });

  it.skipIf(!HAS_BINDING)('resvg binding renders favicon.svg to a 192 PNG consistent with the assets', async () => {
    const mod = (await import(/* @vite-ignore */ RESVG_MODULE)) as {
      Resvg: new (svg: string, options?: { fitTo?: { mode: 'width'; value: number } }) => {
        render(): { asPng(): Uint8Array }
      }
    };
    const favicon = readFileSync(join(ICONS_DIR, '..', 'favicon.svg'), 'utf8');
    const png = Buffer.from(new mod.Resvg(favicon, { fitTo: { mode: 'width', value: 192 } }).render().asPng());
    expect(png.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    expect(png.readUInt32BE(16)).toBe(192);
    expect(png.readUInt32BE(20)).toBe(192);
  });
});
