import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TRANSFORM,
  MAX_OVERLAY_SCALE,
  MIN_OVERLAY_SCALE,
  dragTransform,
  fitSize,
  isAtMaxScale,
  isAtMinScale,
  isDefaultTransform,
  overlayRect,
  pinchTransform,
  scaleBy,
  toggleFlip,
} from './geometry';

describe('fitSize', () => {
  it('fits a 3:4 photo exactly onto a 3:4 stage', () => {
    expect(fitSize(360, 480, 1080, 1440)).toEqual({ width: 360, height: 480 });
  });

  it('fits a landscape photo by width', () => {
    expect(fitSize(360, 480, 1200, 600)).toEqual({ width: 360, height: 180 });
  });

  it('fits a very tall photo by height', () => {
    expect(fitSize(360, 480, 300, 1200)).toEqual({ width: 120, height: 480 });
  });

  it('returns zeros when a dimension is missing', () => {
    expect(fitSize(0, 480, 100, 100)).toEqual({ width: 0, height: 0 });
    expect(fitSize(360, 480, 0, 100)).toEqual({ width: 0, height: 0 });
  });
});

describe('overlayRect', () => {
  it('centers the fitted image on the stage by default', () => {
    expect(overlayRect(DEFAULT_TRANSFORM, 360, 480, 1200, 600)).toEqual({
      left: 0,
      top: 150,
      width: 360,
      height: 180,
    });
  });

  it('keeps the center fixed while scaling', () => {
    expect(overlayRect({ ...DEFAULT_TRANSFORM, scale: 2 }, 360, 480, 1200, 600)).toEqual({
      left: -180,
      top: 60,
      width: 720,
      height: 360,
    });
  });

  it('places the center at cx/cy of the stage', () => {
    const rect = overlayRect({ ...DEFAULT_TRANSFORM, cx: 0.25, scale: 0.5 }, 360, 480, 1200, 600);
    // fit = 360×180, scale 0.5 → 180×90; center = (90, 240)
    expect(rect).toEqual({ left: 0, top: 195, width: 180, height: 90 });
  });
});

describe('dragTransform', () => {
  it('moves by the finger distance relative to the stage size', () => {
    const moved = dragTransform(DEFAULT_TRANSFORM, { x: 100, y: 100 }, { x: 190, y: 148 }, 360, 480);
    expect(moved.cx).toBeCloseTo(0.75);
    expect(moved.cy).toBeCloseTo(0.6);
    expect(moved.scale).toBe(1);
    expect(moved.flipX).toBe(false);
  });

  it('keeps the overlay center on the stage', () => {
    const topLeft = dragTransform(DEFAULT_TRANSFORM, { x: 100, y: 100 }, { x: -5000, y: -5000 }, 360, 480);
    expect(topLeft.cx).toBe(0);
    expect(topLeft.cy).toBe(0);

    const bottomRight = dragTransform(DEFAULT_TRANSFORM, { x: 100, y: 100 }, { x: 5000, y: 5000 }, 360, 480);
    expect(bottomRight.cx).toBe(1);
    expect(bottomRight.cy).toBe(1);
  });

  it('does not mutate the transform it started from', () => {
    const start = { ...DEFAULT_TRANSFORM };
    dragTransform(start, { x: 0, y: 0 }, { x: 50, y: 50 }, 360, 480);
    expect(start).toEqual(DEFAULT_TRANSFORM);
  });

  it('ignores drags when the stage has no size yet', () => {
    expect(dragTransform(DEFAULT_TRANSFORM, { x: 0, y: 0 }, { x: 50, y: 50 }, 0, 0)).toEqual(DEFAULT_TRANSFORM);
  });
});

describe('pinchTransform', () => {
  const from = { a: { x: 100, y: 200 }, b: { x: 200, y: 200 } }; // fingers 100px apart, midpoint (150, 200)

  it('doubles the scale when the fingers move twice as far apart', () => {
    const pinched = pinchTransform(
      DEFAULT_TRANSFORM,
      from,
      { a: { x: 50, y: 200 }, b: { x: 250, y: 200 } },
      360,
      480,
    );
    expect(pinched.scale).toBeCloseTo(2);
    expect(pinched.cx).toBeCloseTo(0.5);
    expect(pinched.cy).toBeCloseTo(0.5);
  });

  it('halves the scale when the fingers come twice as close', () => {
    const pinched = pinchTransform(
      DEFAULT_TRANSFORM,
      from,
      { a: { x: 125, y: 200 }, b: { x: 175, y: 200 } },
      360,
      480,
    );
    expect(pinched.scale).toBeCloseTo(0.5);
  });

  it('follows the midpoint of the fingers', () => {
    const pinched = pinchTransform(
      DEFAULT_TRANSFORM,
      from,
      { a: { x: 118, y: 200 }, b: { x: 218, y: 200 } }, // same distance, shifted 18px right
      360,
      480,
    );
    expect(pinched.scale).toBeCloseTo(1);
    expect(pinched.cx).toBeCloseTo(0.5 + 18 / 360);
    expect(pinched.cy).toBeCloseTo(0.5);
  });

  it('clamps at the largest and smallest allowed scale', () => {
    const huge = pinchTransform(DEFAULT_TRANSFORM, from, { a: { x: 0, y: 200 }, b: { x: 1000, y: 200 } }, 360, 480);
    expect(huge.scale).toBe(MAX_OVERLAY_SCALE);

    const tiny = pinchTransform(DEFAULT_TRANSFORM, from, { a: { x: 149.9, y: 200 }, b: { x: 150.1, y: 200 } }, 360, 480);
    expect(tiny.scale).toBe(MIN_OVERLAY_SCALE);
  });

  it('does nothing if both fingers started on the same spot', () => {
    const same = { a: { x: 100, y: 100 }, b: { x: 100, y: 100 } };
    expect(pinchTransform(DEFAULT_TRANSFORM, same, { a: { x: 0, y: 100 }, b: { x: 200, y: 100 } }, 360, 480)).toEqual(
      DEFAULT_TRANSFORM,
    );
  });
});

describe('scaleBy / toggleFlip / helpers', () => {
  it('scales up and down by the button factor', () => {
    expect(scaleBy(DEFAULT_TRANSFORM, 1.25).scale).toBeCloseTo(1.25);
    expect(scaleBy(DEFAULT_TRANSFORM, 0.8).scale).toBeCloseTo(0.8);
  });

  it('never scales past its limits', () => {
    expect(scaleBy(DEFAULT_TRANSFORM, 100).scale).toBe(MAX_OVERLAY_SCALE);
    expect(scaleBy(DEFAULT_TRANSFORM, 0.0001).scale).toBe(MIN_OVERLAY_SCALE);
  });

  it('reports when the limits are reached', () => {
    expect(isAtMinScale({ ...DEFAULT_TRANSFORM, scale: MIN_OVERLAY_SCALE })).toBe(true);
    expect(isAtMinScale(DEFAULT_TRANSFORM)).toBe(false);
    expect(isAtMaxScale({ ...DEFAULT_TRANSFORM, scale: MAX_OVERLAY_SCALE })).toBe(true);
    expect(isAtMaxScale(DEFAULT_TRANSFORM)).toBe(false);
  });

  it('flips back and forth', () => {
    const flipped = toggleFlip(DEFAULT_TRANSFORM);
    expect(flipped.flipX).toBe(true);
    expect(toggleFlip(flipped).flipX).toBe(false);
    expect(isDefaultTransform(DEFAULT_TRANSFORM)).toBe(true);
    expect(isDefaultTransform(flipped)).toBe(false);
    expect(isDefaultTransform(scaleBy(DEFAULT_TRANSFORM, 1.25))).toBe(false);
    expect(isDefaultTransform({ ...DEFAULT_TRANSFORM, cx: 0.6 })).toBe(false);
  });
});
