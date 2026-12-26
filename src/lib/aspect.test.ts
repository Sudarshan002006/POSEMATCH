import { describe, expect, it } from 'vitest';
import { ASPECT_RATIOS, aspectValue, fitWidthCss } from './aspect';

describe('fitWidthCss', () => {
  it('gives the stage width formula for common shapes', () => {
    expect(fitWidthCss(3, 4)).toBe('min(100cqw, 75cqh)');
    expect(fitWidthCss(1, 1)).toBe('min(100cqw, 100cqh)');
    expect(fitWidthCss(4, 3)).toBe('min(100cqw, 133.3333cqh)');
    expect(fitWidthCss(9, 16)).toBe('min(100cqw, 56.25cqh)');
    expect(fitWidthCss(16, 9)).toBe('min(100cqw, 177.7778cqh)');
  });

  it('works for raw pixel shapes too (result preview)', () => {
    expect(fitWidthCss(360, 480)).toBe('min(100cqw, 75cqh)');
    expect(fitWidthCss(1440, 810)).toBe('min(100cqw, 177.7778cqh)');
  });

  it('every preset fits inside a container (width never exceeds 100% and height stays ≤ 100%)', () => {
    for (const ratio of ASPECT_RATIOS) {
      const css = fitWidthCss(ratio.width, ratio.height);
      const match = /^min\(100cqw, ([\d.]+)cqh\)$/.exec(css);
      expect(match, css).not.toBeNull();
      const widthIfHeightLimited = Number(match![1]);
      // If the width were limited by height, the resulting height (width ÷ aspect) must be ≤ 100cqh.
      expect(widthIfHeightLimited / aspectValue(ratio)).toBeCloseTo(100, 3);
    }
  });
});
