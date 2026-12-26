/**
 * Reference photo pipeline: check → decode → normalize.
 *
 * Every uploaded reference goes through `prepareReference()`:
 *   1. quick checks (file kind, size) before any heavy work
 *   2. decode with EXIF rotation applied (phone photos are often stored sideways)
 *   3. reject tiny images
 *   4. downscale anything larger than 2048 px on its longest side
 *
 * The result is a display-ready Blob plus its exact pixel dimensions.
 */

export type ReferenceImageErrorCode = 'empty' | 'type' | 'too-large' | 'too-small' | 'decode' | 'encode';

/** An upload problem with a message that is safe to show to the user. */
export class ReferenceImageError extends Error {
  readonly code: ReferenceImageErrorCode;

  constructor(code: ReferenceImageErrorCode, message: string) {
    super(message);
    this.name = 'ReferenceImageError';
    this.code = code;
  }
}

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB uploaded file limit
export const MAX_UPLOAD_MB = MAX_UPLOAD_BYTES / (1024 * 1024);
export const MIN_REFERENCE_SIDE = 160; // px — smaller than this is useless as a pose reference
export const MAX_REFERENCE_SIDE = 2048; // px — longest side after normalization

const ALLOWED_HINTS = 'JPG, PNG or WebP';

function formatMegabytes(bytes: number): string {
  // One decimal, with a pointless ".0" removed: 20.5 → "20.5", 25 → "25".
  return `${Number((bytes / (1024 * 1024)).toFixed(1))} MB`;
}

/**
 * Cheap checks that don't need to decode the image.
 * Returns the problem, or `null` when the file is worth decoding.
 */
export function checkFileBasics(file: { type: string; size: number }): ReferenceImageError | null {
  const type = file.type.toLowerCase();

  if (file.size <= 0) {
    return new ReferenceImageError('empty', 'That file is empty. Try another photo.');
  }

  if (type === 'image/svg+xml') {
    return new ReferenceImageError('type', `SVG files can't be used as a reference. Choose a ${ALLOWED_HINTS} photo.`);
  }

  // Some Android file pickers report an empty type (or a generic one) for real photos,
  // so those are allowed through and given a chance to decode. Anything clearly not an
  // image (PDF, video, text…) is rejected right here.
  const mightBeImage = type === '' || type === 'application/octet-stream' || type.startsWith('image/');
  if (!mightBeImage) {
    return new ReferenceImageError('type', `That file isn't a photo. Choose a ${ALLOWED_HINTS} image.`);
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return new ReferenceImageError(
      'too-large',
      `That photo is ${formatMegabytes(file.size)} — the limit is ${MAX_UPLOAD_MB} MB. Try a smaller one.`,
    );
  }

  return null;
}

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  /** Frees memory (ImageBitmap) or the object URL (HTMLImageElement). */
  close: () => void;
}

/**
 * Decodes the file into something we can draw on a canvas.
 * `imageOrientation: 'from-image'` makes the browser apply EXIF rotation, so a
 * sideways-stored portrait photo comes out upright.
 */
async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch {
      // Fall through to the <img> path: it handles a few formats createImageBitmap rejects.
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) {
      throw new Error('Image has no pixels');
    }
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      close: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

function encodeCanvas(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new ReferenceImageError('encode', "We couldn't prepare that image. Try another photo."));
      },
      type,
      quality,
    );
  });
}

export interface PreparedReference {
  blob: Blob;
  width: number;
  height: number;
}

/** Validates, decodes and (if needed) downscales an uploaded reference photo. */
export async function prepareReference(file: File): Promise<PreparedReference> {
  const basicError = checkFileBasics(file);
  if (basicError) throw basicError;

  let decoded: DecodedImage;
  try {
    decoded = await decodeImage(file);
  } catch {
    throw new ReferenceImageError(
      'decode',
      `We couldn't open that image. It may be damaged, or in a format this browser doesn't support. Try a ${ALLOWED_HINTS} photo.`,
    );
  }

  try {
    if (decoded.width < MIN_REFERENCE_SIDE || decoded.height < MIN_REFERENCE_SIDE) {
      throw new ReferenceImageError(
        'too-small',
        `That photo is too small (${decoded.width}×${decoded.height}). Choose one at least ${MIN_REFERENCE_SIDE} pixels on each side.`,
      );
    }

    const longestSide = Math.max(decoded.width, decoded.height);
    const type = file.type.toLowerCase();
    const isHeic = type === 'image/heic' || type === 'image/heif';

    // Already a sensible size and a normal web image? Keep the original file
    // untouched — no re-encoding, no quality loss.
    if (longestSide <= MAX_REFERENCE_SIDE && type.startsWith('image/') && !isHeic) {
      return { blob: file, width: decoded.width, height: decoded.height };
    }

    // Otherwise redraw at (at most) 2048 px on the longest side. This also bakes
    // in EXIF rotation and gives oddly-typed files a clean format.
    const ratio = Math.min(1, MAX_REFERENCE_SIDE / longestSide);
    const width = Math.max(1, Math.round(decoded.width * ratio));
    const height = Math.max(1, Math.round(decoded.height * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new ReferenceImageError('encode', "We couldn't prepare that image. Try another photo.");
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(decoded.source, 0, 0, width, height);

    // Photos become JPEG (small). Formats that may have transparency (PNG, WebP, GIF…)
    // are encoded as WebP to keep the alpha channel — browsers without a WebP encoder
    // (older Safari) automatically fall back to PNG, which also keeps transparency.
    const opaqueSource = type === 'image/jpeg' || isHeic || type === '';
    const blob = await encodeCanvas(canvas, opaqueSource ? 'image/jpeg' : 'image/webp', 0.9);

    return { blob, width, height };
  } finally {
    decoded.close();
  }
}
