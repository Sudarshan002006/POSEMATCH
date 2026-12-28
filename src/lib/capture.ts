/**
 * Photo capture: turn the live camera frame into a JPEG of the chosen shape.
 *
 * The saved photo must look exactly like the preview, which shows the video
 * with CSS `object-cover` inside the stage. So instead of screenshotting the
 * screen (which would include the overlay, grid, and buttons!), we copy pixels
 * straight from the <video> element, cropping the centre to the chosen aspect
 * ratio ourselves.
 *
 * The pure functions (coverCrop, captureOutputSize) have unit tests; the
 * draw/capture functions need a real browser canvas.
 */
import type { Size } from './geometry';

/** Longest side of a saved photo, in pixels. Larger frames are scaled down to this. */
export const MAX_CAPTURE_SIDE = 1440;
export const CAPTURE_JPEG_QUALITY = 0.92;

export class CaptureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CaptureError';
  }
}

export interface CropRect {
  /** Left edge of the crop inside the video frame, in video pixels. */
  sx: number;
  /** Top edge. */
  sy: number;
  /** Crop width. */
  sw: number;
  /** Crop height. */
  sh: number;
}

/**
 * The centred crop rectangle (shape = `aspect` = width ÷ height) to cut out of
 * a `videoWidth × videoHeight` frame — the same framing `object-cover` shows
 * in the preview.
 *
 *   aspect 3:4, wide video (1920×1080): keep full height, trim sides → 810×1080
 *   aspect 3:4, tall video (1080×1920): keep full width, trim top/bottom → 1080×1440
 *   aspect 1:1, wide video (1920×1080): centre square → 1080×1080
 *   aspect 16:9, tall video (1080×1920): centre band → 1080×607.5
 */
export function coverCrop(videoWidth: number, videoHeight: number, aspect: number): CropRect | null {
  if (!(videoWidth > 0) || !(videoHeight > 0) || !(aspect > 0)) return null;

  const videoAspect = videoWidth / videoHeight;
  if (videoAspect > aspect) {
    const sw = videoHeight * aspect;
    return { sx: (videoWidth - sw) / 2, sy: 0, sw, sh: videoHeight };
  }

  const sh = videoWidth / aspect;
  return { sx: 0, sy: (videoHeight - sh) / 2, sw: videoWidth, sh };
}

/**
 * Pixel size of the saved photo for a crop: keep the native resolution, but
 * scale down so the longest side is at most `maxSide`. The longer side is
 * rounded first and the shorter side follows the exact shape, so there is no
 * stretching and the photo keeps the selected ratio.
 */
export function captureOutputSize(crop: Size, aspect: number, maxSide = MAX_CAPTURE_SIDE): Size {
  if (!(crop.width > 0) || !(crop.height > 0) || !(aspect > 0)) return { width: 0, height: 0 };
  const scale = Math.min(1, maxSide / Math.max(crop.width, crop.height));

  if (aspect >= 1) {
    // Landscape or square: width is the longer (or equal) side.
    const width = Math.max(1, Math.round(crop.width * scale));
    const height = Math.max(1, Math.round(width / aspect));
    return { width, height };
  }

  // Portrait: height is the longer side.
  const height = Math.max(1, Math.round(crop.height * scale));
  const width = Math.max(1, Math.round(height * aspect));
  return { width, height };
}

/**
 * Draws the cropped camera frame onto `ctx`'s canvas, which must already be
 * sized to the returned dimensions. When `mirror` is true (front camera) the
 * image is flipped left↔right, because the preview is mirrored with CSS but
 * the raw video pixels are not.
 *
 * Returns the canvas size used, or null if the source has no pixels.
 */
export function drawCaptureFrame(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  mirror: boolean,
  aspect: number,
): Size | null {
  const crop = coverCrop(sourceWidth, sourceHeight, aspect);
  if (!crop) return null;

  const size = captureOutputSize({ width: crop.sw, height: crop.sh }, aspect);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (mirror) {
    // Flip the coordinate system, then draw normally.
    ctx.translate(size.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, size.width, size.height);
  ctx.restore();
  return size;
}

export interface CapturedFrame {
  blob: Blob;
  width: number;
  height: number;
  /** True when the frame was mirrored (front camera) to match the preview. */
  mirrored: boolean;
}

/**
 * Captures the current frame of the live <video> as a JPEG of shape `aspect`.
 * Only camera pixels are drawn — the DOM overlay, grid and controls are not
 * part of the video element, so they can never end up in the photo.
 */
export async function capturePhoto(
  video: HTMLVideoElement,
  options: { mirrored: boolean; aspect: number },
): Promise<CapturedFrame> {
  if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
    throw new CaptureError("The camera wasn't ready yet. Wait a second and try again.");
  }

  const { aspect, mirrored } = options;
  const crop = coverCrop(video.videoWidth, video.videoHeight, aspect);
  if (!crop) {
    throw new CaptureError("The camera didn't send a picture. Try again.");
  }

  const { width, height } = captureOutputSize({ width: crop.sw, height: crop.sh }, aspect);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new CaptureError("This browser couldn't create the photo. Try again.");
  }

  drawCaptureFrame(ctx, video, video.videoWidth, video.videoHeight, mirrored, aspect);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new CaptureError("This browser couldn't save the photo. Try again."));
      },
      'image/jpeg',
      CAPTURE_JPEG_QUALITY,
    );
  });

  return { blob, width, height, mirrored };
}
