/**
 * Test v398 AC2/AC6: pure photoClient module (client validation + metadata
 * stripping via canvas).
 *
 * createImageBitmap and canvas are unavailable in the default node/vitest
 * environment; the full pipeline only tests the parts that need no DOM:
 * magic byte sniffing and rejection of EMPTY_FILE/TOO_LARGE/NOT_AN_IMAGE. The
 * re-encode path is tested in the jsdom UI wiring test with a mock.
 */
import { describe, expect, it } from 'vitest';
import {
  PHOTO_CLIENT_MAX_BYTES,
  PHOTO_MIN_DIMENSION,
  preparePhotoForUpload,
  sniffImageMime,
} from './photoClient';

const jpegBytes = (n: number): Uint8Array => {
  const b = new Uint8Array(n);
  b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff;
  return b;
};
const pngBytes = (n: number): Uint8Array => {
  const b = new Uint8Array(n);
  b[0] = 0x89; b[1] = 0x50; b[2] = 0x4e; b[3] = 0x47;
  return b;
};
const webpBytes = (n: number): Uint8Array => {
  const b = new Uint8Array(n);
  b[0] = 0x52; b[1] = 0x49; b[2] = 0x46; b[3] = 0x46;
  b[8] = 0x57; b[9] = 0x45; b[10] = 0x42; b[11] = 0x50;
  return b;
};

describe('sniffImageMime', () => {
  it('JPEG FF D8 FF is recognized at the start of the file', () => {
    expect(sniffImageMime(jpegBytes(16))).toBe('image/jpeg');
  });

  it('PNG 89504E47 is recognized', () => {
    expect(sniffImageMime(pngBytes(16))).toBe('image/png');
  });

  it('WebP RIFF....WEBP is recognized regardless of the RIFF size', () => {
    expect(sniffImageMime(webpBytes(16))).toBe('image/webp');
  });

  it('not an image = null', () => {
    expect(sniffImageMime(new Uint8Array([0x00, 0x01, 0x02, 0x03]))).toBeNull();
    expect(sniffImageMime(new Uint8Array(0))).toBeNull();
  });

  it('a short file does not throw, it just returns null', () => {
    expect(sniffImageMime(new Uint8Array([0x52, 0x49]))).toBeNull();
  });
});

describe('preparePhotoForUpload early rejection without DOM', () => {
  it('EMPTY_FILE for empty bytes', async () => {
    await expect(preparePhotoForUpload(new Uint8Array(0))).rejects.toThrow('EMPTY_FILE');
  });

  it('TOO_LARGE above 10 MB', async () => {
    const big = jpegBytes(PHOTO_CLIENT_MAX_BYTES + 1);
    await expect(preparePhotoForUpload(big)).rejects.toThrow('TOO_LARGE');
  });

  it('NOT_AN_IMAGE for random bytes', async () => {
    await expect(preparePhotoForUpload(new Uint8Array([1, 2, 3, 4, 5]))).rejects.toThrow(
      'NOT_AN_IMAGE',
    );
  });

  it('createImageBitmap failing on a fake JPEG file => NOT_AN_IMAGE', async () => {
    // Is createImageBitmap in jsdom? No; in this node test environment it is
    // undefined so the probe fails and the pipeline rejects honestly.
    await expect(preparePhotoForUpload(jpegBytes(64))).rejects.toThrow('NOT_AN_IMAGE');
  });
});

describe('konstanta', () =>
  it('dimensi minimum terdokumentasi', () => {
    expect(PHOTO_MIN_DIMENSION).toBe(16);
  }));
