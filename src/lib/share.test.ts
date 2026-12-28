import { afterEach, describe, expect, it, vi } from 'vitest';
import { photoFileName, supportsFileSharing } from './share';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('photoFileName', () => {
  it('builds a readable, sortable JPEG name from a timestamp', () => {
    const timestamp = new Date(2026, 11, 28, 14, 5, 9).getTime();
    expect(photoFileName(timestamp)).toBe('posematch-20261228-140509.jpg');
  });
});

describe('supportsFileSharing', () => {
  it('is true when the browser can share image files', () => {
    const canShare = vi.fn(() => true);
    vi.stubGlobal('navigator', { share: vi.fn(), canShare });

    expect(supportsFileSharing()).toBe(true);
    expect(canShare).toHaveBeenCalledTimes(1);
  });

  it('is false when the browser cannot share files or lacks the API', () => {
    vi.stubGlobal('navigator', { share: vi.fn(), canShare: vi.fn(() => false) });
    expect(supportsFileSharing()).toBe(false);

    vi.stubGlobal('navigator', {});
    expect(supportsFileSharing()).toBe(false);
  });

  it('is false when the capability check throws', () => {
    vi.stubGlobal('navigator', {
      share: vi.fn(),
      canShare: vi.fn(() => {
        throw new Error('blocked');
      }),
    });
    expect(supportsFileSharing()).toBe(false);
  });
});
