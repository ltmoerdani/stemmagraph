/**
 * v398 AC2: client-side image preparation before upload.
 *
 * Re-encode via an offscreen canvas + toBlob: decoding the image discards all
 * metadata including EXIF (GPS) because the canvas only keeps pixels, and
 * the browser's encode output does not rewrite the original metadata. No
 * new dependency; sharp is not available in this project.
 *
 * Client-side pre-validation: allowlisted types and a minimum dimension, so that
 * clearly wrong files are rejected before the network; authoritative validation stays
 * on the server (magic bytes, size).
 */

export const PHOTO_CLIENT_MAX_BYTES = 10 * 1024 * 1024;
export const PHOTO_MIN_DIMENSION = 16;

export type ClientPhotoMime = 'image/jpeg' | 'image/png' | 'image/webp';

export type ClientPhotoError =
  | 'EMPTY_FILE'
  | 'TOO_LARGE'
  | 'NOT_AN_IMAGE'
  | 'TOO_SMALL';

/** Coarse client-side MIME detection from magic bytes (not the file name). */
export function sniffImageMime(bytes: Uint8Array): ClientPhotoMime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

/**
 * Decode the image into a bitmap via createImageBitmap, then draw it to an
 * offscreen canvas and re-encode via toBlob (image/jpeg is kept as the default
 * for compatibility; PNG/WebP are forwarded as their original type).
 */
export async function reencodeImageStripMetadata(
  bytes: Uint8Array,
  mime: ClientPhotoMime,
): Promise<Blob> {
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: mime }));
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (ctx === null) throw new Error('canvas 2d context unavailable');
    ctx.drawImage(bitmap, 0, 0);
    const outType = mime === 'image/webp' ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, outType, 0.92));
    if (blob === null) throw new Error('canvas toBlob returned null');
    return blob;
  } finally {
    bitmap.close();
  }
}

/**
 * Full client pipeline: size + magic byte validation, metadata-stripping
 * re-encode, and return an upload-ready blob. Throws an Error carrying a
 * ClientPhotoError code message so the UI can map it to i18n.
 */
export async function preparePhotoForUpload(bytes: Uint8Array): Promise<{
  blob: Blob;
  mime: ClientPhotoMime;
}> {
  if (bytes.length === 0) throw new Error('EMPTY_FILE');
  if (bytes.length > PHOTO_CLIENT_MAX_BYTES) throw new Error('TOO_LARGE');
  const mime = sniffImageMime(bytes);
  if (mime === null) throw new Error('NOT_AN_IMAGE');
  if (typeof createImageBitmap !== 'function') {
    // Environment without the browser image API (node tests): cannot
    // process on the client, so reject honestly instead of sending an unverified file.
    throw new Error('NOT_AN_IMAGE');
  }
  const bitmapProbe = await createImageBitmap(new Blob([bytes as BlobPart], { type: mime })).catch(
    () => null,
  );
  if (bitmapProbe === null) throw new Error('NOT_AN_IMAGE');
  const tooSmall =
    bitmapProbe.width < PHOTO_MIN_DIMENSION || bitmapProbe.height < PHOTO_MIN_DIMENSION;
  bitmapProbe.close();
  if (tooSmall) throw new Error('TOO_SMALL');
  const blob = await reencodeImageStripMetadata(bytes, mime);
  if (blob.size > PHOTO_CLIENT_MAX_BYTES) throw new Error('TOO_LARGE');
  return { blob, mime };
}
