/**
 * Overlay geometry — pure math, no React, no DOM.
 *
 * The overlay is described by an `OverlayTransform`:
 *   cx, cy  → the overlay's CENTER as a fraction of the stage (0.5 = middle)
 *   scale   → size multiplier on top of the "fit inside the stage" size
 *   flipX   → mirror left ↔ right
 *
 * Storing position as fractions (not pixels) means the overlay keeps its
 * relative place when the stage is resized — e.g. when the phone rotates.
 */

export interface Point {
  x: number;
  y: number;
}

export interface OverlayTransform {
  cx: number;
  cy: number;
  scale: number;
  flipX: boolean;
}

export interface Size {
  width: number;
  height: number;
}

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PinchPoints {
  a: Point;
  b: Point;
}

export const DEFAULT_TRANSFORM: OverlayTransform = { cx: 0.5, cy: 0.5, scale: 1, flipX: false };

/** Smallest and largest allowed `scale` (relative to the fitted size). */
export const MIN_OVERLAY_SCALE = 0.35;
export const MAX_OVERLAY_SCALE = 3.5;

/** How much one tap on the bigger / smaller button changes the scale. */
export const OVERLAY_SCALE_STEP = 1.25;

const EPSILON = 0.001;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Keeps the overlay from shrinking/growing past its limits or leaving the stage. */
export function clampTransform(transform: OverlayTransform): OverlayTransform {
  return {
    ...transform,
    cx: clamp(transform.cx, 0, 1),
    cy: clamp(transform.cy, 0, 1),
    scale: clamp(transform.scale, MIN_OVERLAY_SCALE, MAX_OVERLAY_SCALE),
  };
}

export function isDefaultTransform(transform: OverlayTransform): boolean {
  return (
    Math.abs(transform.cx - DEFAULT_TRANSFORM.cx) < EPSILON &&
    Math.abs(transform.cy - DEFAULT_TRANSFORM.cy) < EPSILON &&
    Math.abs(transform.scale - DEFAULT_TRANSFORM.scale) < EPSILON &&
    transform.flipX === DEFAULT_TRANSFORM.flipX
  );
}

export function isAtMinScale(transform: OverlayTransform): boolean {
  return transform.scale <= MIN_OVERLAY_SCALE + EPSILON;
}

export function isAtMaxScale(transform: OverlayTransform): boolean {
  return transform.scale >= MAX_OVERLAY_SCALE - EPSILON;
}

/**
 * The size of an image when fully visible inside the stage ("contain"):
 * one side fills the stage, the other follows the image's aspect ratio.
 */
export function fitSize(stageWidth: number, stageHeight: number, imageWidth: number, imageHeight: number): Size {
  if (stageWidth <= 0 || stageHeight <= 0 || imageWidth <= 0 || imageHeight <= 0) {
    return { width: 0, height: 0 };
  }
  const factor = Math.min(stageWidth / imageWidth, stageHeight / imageHeight);
  return { width: imageWidth * factor, height: imageHeight * factor };
}

/** Where to draw the overlay, in stage pixels. */
export function overlayRect(
  transform: OverlayTransform,
  stageWidth: number,
  stageHeight: number,
  imageWidth: number,
  imageHeight: number,
): Rect {
  const fit = fitSize(stageWidth, stageHeight, imageWidth, imageHeight);
  const width = fit.width * transform.scale;
  const height = fit.height * transform.scale;
  return {
    left: transform.cx * stageWidth - width / 2,
    top: transform.cy * stageHeight - height / 2,
    width,
    height,
  };
}

/** One finger moving: slide the overlay by how far the finger travelled. */
export function dragTransform(
  start: OverlayTransform,
  from: Point,
  to: Point,
  stageWidth: number,
  stageHeight: number,
): OverlayTransform {
  if (stageWidth <= 0 || stageHeight <= 0) return start;
  return clampTransform({
    ...start,
    cx: start.cx + (to.x - from.x) / stageWidth,
    cy: start.cy + (to.y - from.y) / stageHeight,
  });
}

/**
 * Two fingers: the scale follows how much the distance between them changed,
 * and the overlay follows the movement of the point between the fingers.
 */
export function pinchTransform(
  start: OverlayTransform,
  from: PinchPoints,
  to: PinchPoints,
  stageWidth: number,
  stageHeight: number,
): OverlayTransform {
  if (stageWidth <= 0 || stageHeight <= 0) return start;
  const startDistance = distance(from.a, from.b);
  if (startDistance < EPSILON) return start; // both fingers started on the same spot

  const fromMid = midpoint(from.a, from.b);
  const toMid = midpoint(to.a, to.b);

  return clampTransform({
    ...start,
    scale: start.scale * (distance(to.a, to.b) / startDistance),
    cx: start.cx + (toMid.x - fromMid.x) / stageWidth,
    cy: start.cy + (toMid.y - fromMid.y) / stageHeight,
  });
}

/** Multiply the scale (used by the bigger / smaller buttons). */
export function scaleBy(transform: OverlayTransform, factor: number): OverlayTransform {
  return clampTransform({ ...transform, scale: transform.scale * factor });
}

/** Mirror the overlay horizontally. */
export function toggleFlip(transform: OverlayTransform): OverlayTransform {
  return { ...transform, flipX: !transform.flipX };
}
