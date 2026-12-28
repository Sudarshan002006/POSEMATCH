import { describe, expect, it } from 'vitest';
import { aspectValue, ASPECT_RATIOS, DEFAULT_ASPECT } from './aspect';
import { MAX_CAPTURE_SIDE, captureOutputSize, coverCrop } from './capture';

const P34 = 3 / 4;
const P43 = 4 / 3;
const P11 = 1;
const P916 = 9 / 16;
const P169 = 16 / 9;

describe('coverCrop (3:4 default shape)', () => {
  it('crops a wide landscape frame (1920×1080) to a centred 3:4 portrait', () => {
    expect(coverCrop(1920, 1080, P34)).toEqual({ sx: 555, sy: 0, sw: 810, sh: 1080 });
  });

  it('crops a tall portrait frame (1080×1920) by trimming top and bottom', () => {
    expect(coverCrop(1080, 1920, P34)).toEqual({ sx: 0, sy: 240, sw: 1080, sh: 1440 });
  });

  it('crops a classic 4:3 webcam frame (640×480)', () => {
    expect(coverCrop(640, 480, P34)).toEqual({ sx: 140, sy: 0, sw: 360, sh: 480 });
  });

  it('keeps the whole frame when it is already 3:4', () => {
    expect(coverCrop(300, 400, P34)).toEqual({ sx: 0, sy: 0, sw: 300, sh: 400 });
  });

  it('returns null when the frame has no size yet', () => {
    expect(coverCrop(0, 0, P34)).toBeNull();
    expect(coverCrop(1920, 0, P34)).toBeNull();
    expect(coverCrop(-100, 200, P34)).toBeNull();
  });
});

describe('coverCrop (other shapes)', () => {
  it('square 1:1 from a 4:3 webcam frame → centred 480×480', () => {
    expect(coverCrop(640, 480, P11)).toEqual({ sx: 80, sy: 0, sw: 480, sh: 480 });
  });

  it('landscape 4:3 from a 4:3 webcam frame → the whole frame', () => {
    expect(coverCrop(640, 480, P43)).toEqual({ sx: 0, sy: 0, sw: 640, sh: 480 });
  });

  it('landscape 4:3 from a tall phone frame (720×1280) → centre band 720×540', () => {
    expect(coverCrop(720, 1280, P43)).toEqual({ sx: 0, sy: 370, sw: 720, sh: 540 });
  });

  it('story 9:16 from a wide video (1920×1080) → centre strip 607.5×1080', () => {
    expect(coverCrop(1920, 1080, P916)).toEqual({ sx: 656.25, sy: 0, sw: 607.5, sh: 1080 });
  });

  it('story 9:16 from a tall phone frame (1080×1920) → the whole frame', () => {
    expect(coverCrop(1080, 1920, P916)).toEqual({ sx: 0, sy: 0, sw: 1080, sh: 1920 });
  });

  it('wide 16:9 from a tall phone frame (1080×1920) → centre band 1080×607.5', () => {
    expect(coverCrop(1080, 1920, P169)).toEqual({ sx: 0, sy: 656.25, sw: 1080, sh: 607.5 });
  });

  it('wide 16:9 from a 16:9 video (1920×1080) → the whole frame', () => {
    expect(coverCrop(1920, 1080, P169)).toEqual({ sx: 0, sy: 0, sw: 1920, sh: 1080 });
  });

  it('every preset shape produces a centred crop of that exact shape from every video shape', () => {
    for (const ratio of ASPECT_RATIOS) {
      const aspect = aspectValue(ratio);
      for (const [w, h] of [
        [1920, 1080],
        [1280, 720],
        [1080, 1920],
        [480, 640],
        [4000, 3000],
        [333, 777],
      ]) {
        const crop = coverCrop(w, h, aspect)!;
        expect(crop.sw / crop.sh).toBeCloseTo(aspect, 6);
        // centered horizontally and vertically
        expect(crop.sx).toBeCloseTo((w - crop.sw) / 2, 6);
        expect(crop.sy).toBeCloseTo((h - crop.sh) / 2, 6);
        // never larger than the frame, and fills one dimension completely
        expect(crop.sw).toBeLessThanOrEqual(w + 1e-9);
        expect(crop.sh).toBeLessThanOrEqual(h + 1e-9);
        expect(Math.min(crop.sx, crop.sy)).toBeCloseTo(0, 6);
      }
    }
  });

  it('rejects a non-positive aspect', () => {
    expect(coverCrop(640, 480, 0)).toBeNull();
    expect(coverCrop(640, 480, -1)).toBeNull();
  });
});

describe('captureOutputSize', () => {
  it('keeps native pixels when the crop is small enough', () => {
    expect(captureOutputSize({ width: 810, height: 1080 }, P34)).toEqual({ width: 810, height: 1080 });
    expect(captureOutputSize({ width: 1080, height: 1440 }, P34)).toEqual({ width: 1080, height: 1440 });
  });

  it('scales a 4K 3:4 crop down to a 1440px long side (1080×1440)', () => {
    expect(captureOutputSize({ width: 1620, height: 2160 }, P34)).toEqual({ width: 1080, height: 1440 });
  });

  it('never scales a small crop up', () => {
    expect(captureOutputSize({ width: 360, height: 480 }, P34)).toEqual({ width: 360, height: 480 });
  });

  it('honours a custom max long side (used by tests and future settings)', () => {
    expect(captureOutputSize({ width: 300, height: 400 }, P34, 200)).toEqual({ width: 150, height: 200 });
  });

  it('caps the long side for landscape, square and story shapes too', () => {
    // 4K square crop 2160×2160 → 1440×1440
    expect(captureOutputSize({ width: 2160, height: 2160 }, P11)).toEqual({ width: 1440, height: 1440 });
    // 4K landscape crop 2160×1215 → 1440×810
    expect(captureOutputSize({ width: 2160, height: 1215 }, P169)).toEqual({ width: 1440, height: 810 });
    // 4K story crop 1215×2160 → 810×1440
    expect(captureOutputSize({ width: 1215, height: 2160 }, P916)).toEqual({ width: 810, height: 1440 });
    // 4K 4:3 crop 2160×1620 → 1440×1080
    expect(captureOutputSize({ width: 2160, height: 1620 }, P43)).toEqual({ width: 1440, height: 1080 });
  });

  it('keeps native landscape pixels when already under the cap', () => {
    expect(captureOutputSize({ width: 640, height: 480 }, P43)).toEqual({ width: 640, height: 480 });
    expect(captureOutputSize({ width: 720, height: 540 }, P43)).toEqual({ width: 720, height: 540 });
    expect(captureOutputSize({ width: 640, height: 360 }, P169)).toEqual({ width: 640, height: 360 });
  });

  it('every output has the selected shape for every common video size', () => {
    for (const ratio of ASPECT_RATIOS) {
      const aspect = aspectValue(ratio);
      for (const [w, h] of [
        [1920, 1080],
        [1280, 720],
        [1080, 1920],
        [640, 480],
        [720, 1280],
        [3840, 2160],
      ]) {
        const crop = coverCrop(w, h, aspect)!;
        const out = captureOutputSize({ width: crop.sw, height: crop.sh }, aspect);
        expect(Math.max(out.width, out.height)).toBeLessThanOrEqual(MAX_CAPTURE_SIDE);
        expect(Math.abs(out.width / out.height - aspect)).toBeLessThan(0.003);
      }
    }
  });

  it('returns zeros for an empty crop or bad aspect', () => {
    expect(captureOutputSize({ width: 0, height: 0 }, P34)).toEqual({ width: 0, height: 0 });
    expect(captureOutputSize({ width: 300, height: 400 }, 0)).toEqual({ width: 0, height: 0 });
  });
});

describe('aspect presets', () => {
  it('offers five shapes with 3:4 portrait as default', () => {
    expect(ASPECT_RATIOS.map((r) => r.id)).toEqual(['3:4', '4:3', '1:1', '9:16', '16:9']);
    expect(DEFAULT_ASPECT.id).toBe('3:4');
    expect(aspectValue(DEFAULT_ASPECT)).toBe(0.75);
  });

  it('includes at least one landscape, one square and one tall shape', () => {
    const values = ASPECT_RATIOS.map(aspectValue);
    expect(values.some((v) => v > 1)).toBe(true);
    expect(values.some((v) => v === 1)).toBe(true);
    expect(values.some((v) => v < 0.7)).toBe(true);
  });
});
