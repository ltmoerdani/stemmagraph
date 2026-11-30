// Guards for the ADR 0010 raster upgrade: the pure raster module, the
// format flag resolution, and the fallback contract. The binding tests
// skip cleanly when @resvg/resvg-js is not installed (it is an
// optionalDependency, so npm ci without platform bindings must pass).

import { describe, expect, it, vi } from 'vitest';
import {
  buildOgImageResponse,
  OG_RASTER_HEIGHT,
  OG_RASTER_WIDTH,
  OgRasterUnavailable,
  ogSvgToPng,
  resolveOgFormat,
} from './og-raster';
import { buildShareOgImageSvg, SHARE_OG_IMAGE_HEIGHT, SHARE_OG_IMAGE_WIDTH } from './og-image';

// PNG layout: 8-byte signature, then the IHDR chunk (length, type at
// bytes 12..16, width at 16, height at 20, both big-endian).
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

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

const sampleSvg = buildShareOgImageSvg({ title: 'Keluarga Besar Contoh', subtitle: 'Stemmagraph' });

describe('resolveOgFormat', () => {
  it('only the png value opens the raster path', () => {
    expect(resolveOgFormat('png')).toBe('png');
  });

  it('the default and other values stay svg byte-identical to v1', () => {
    expect(resolveOgFormat(undefined)).toBe('svg');
    expect(resolveOgFormat('')).toBe('svg');
    expect(resolveOgFormat('PNG')).toBe('svg');
    expect(resolveOgFormat('raster')).toBe('svg');
  });
});

describe('ogSvgToPng with native binding', () => {
  it.skipIf(!HAS_BINDING)('renders a real PNG with the signature and a 1200x630 IHDR', async () => {
    const png = await ogSvgToPng(sampleSvg);
    expect(png.byteLength).toBeGreaterThan(0);
    const bytes = Buffer.from(png);
    expect(bytes.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    expect(bytes.subarray(12, 16).toString('ascii')).toBe('IHDR');
    expect(bytes.readUInt32BE(16)).toBe(OG_RASTER_WIDTH);
    expect(bytes.readUInt32BE(20)).toBe(OG_RASTER_HEIGHT);
  });

  it.skipIf(!HAS_BINDING)('the size follows the og-image constants, not new literals', () => {
    expect(OG_RASTER_WIDTH).toBe(SHARE_OG_IMAGE_WIDTH);
    expect(OG_RASTER_HEIGHT).toBe(SHARE_OG_IMAGE_HEIGHT);
  });

  it.skipIf(!HAS_BINDING)('broken SVG throws OgRasterUnavailable, not a raw error', async () => {
    await expect(ogSvgToPng('<svg><unclosed>')).rejects.toBeInstanceOf(OgRasterUnavailable);
  });
});

describe('buildOgImageResponse routing', () => {
  const raster = vi.fn(async () => new Uint8Array([1, 2, 3]));

  it('the svg format never calls the rasterizer', async () => {
    const image = await buildOgImageResponse(sampleSvg, 'svg', raster);
    expect(raster).not.toHaveBeenCalled();
    expect(image.kind).toBe('svg');
    expect(image.contentType).toBe('image/svg+xml');
    expect(image.kind === 'svg' && image.body).toBe(sampleSvg);
  });

  it('the png format calls the rasterizer once and wraps the PNG', async () => {
    const image = await buildOgImageResponse(sampleSvg, 'png', raster);
    expect(raster).toHaveBeenCalledTimes(1);
    expect(image.kind).toBe('png');
    expect(image.contentType).toBe('image/png');
    expect(image.kind === 'png' && Buffer.compare(image.body, Buffer.from([1, 2, 3]))).toBe(0);
  });

  it('fallback: an OgRasterUnavailable rasterizer falls back to SVG 200 without throwing', async () => {
    const failing = vi.fn(async () => {
      throw new OgRasterUnavailable('binding missing');
    });
    const image = await buildOgImageResponse(sampleSvg, 'png', failing);
    expect(failing).toHaveBeenCalledTimes(1);
    expect(image.kind).toBe('svg');
    expect(image.kind === 'svg' && image.body).toBe(sampleSvg);
  });

  it('a non-unavailable error from the rasterizer is forwarded, not swallowed', async () => {
    const exploding = vi.fn(async () => {
      throw new Error('boom');
    });
    await expect(buildOgImageResponse(sampleSvg, 'png', exploding)).rejects.toThrow('boom');
  });
});

describe('OgRasterUnavailable identity', () => {
  it('carries an honest name and message', () => {
    const err = new OgRasterUnavailable('reason-x');
    expect(err.name).toBe('OgRasterUnavailable');
    expect(err.message).toContain('OG rasterization unavailable');
    expect(err instanceof Error).toBe(true);
  });
});
