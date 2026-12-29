import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ThirdsGrid } from './ThirdsGrid';

describe('ThirdsGrid', () => {
  const html = renderToStaticMarkup(createElement(ThirdsGrid));

  it('uses a normalized 3x3 viewBox stretched to any preview aspect ratio', () => {
    expect(html).toContain('viewBox="0 0 3 3"');
    expect(html).toContain('preserveAspectRatio="none"');
    expect(html).not.toContain('viewBox="0 0 360 480"');
  });

  it('draws two vertical and two horizontal lines at exact thirds', () => {
    const line = 'M1 0V3M2 0V3M0 1H3M0 2H3';
    expect(html.match(new RegExp(`d="${line}"`, 'g'))).toHaveLength(2);
  });

  it('fills the whole stage and keeps stroke widths consistent when stretched', () => {
    expect(html).toContain('absolute inset-0 h-full w-full');
    expect(html.match(/vector-effect="non-scaling-stroke"/g)).toHaveLength(2);
  });
});
