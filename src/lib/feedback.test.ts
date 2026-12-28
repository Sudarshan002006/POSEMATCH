import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  isCaptureSoundSupported,
  isHapticsSupported,
  triggerCaptureFeedback,
  vibrateForCapture,
} from './feedback';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('capture feedback', () => {
  it('reports audio as unsupported outside the browser and never throws', () => {
    expect(isCaptureSoundSupported()).toBe(false);
    expect(() => triggerCaptureFeedback({ captureSound: true, haptics: false })).not.toThrow();
  });

  it('detects and uses the Vibration API when present', () => {
    const vibrate = vi.fn().mockReturnValue(true);
    vi.stubGlobal('navigator', { vibrate });

    expect(isHapticsSupported()).toBe(true);
    triggerCaptureFeedback({ captureSound: false, haptics: true });
    expect(vibrate).toHaveBeenCalledWith(12);
  });

  it('respects the haptics setting and ignores blocked or missing vibration', () => {
    const vibrate = vi.fn().mockReturnValue(true);
    vi.stubGlobal('navigator', { vibrate });

    triggerCaptureFeedback({ captureSound: false, haptics: false });
    expect(vibrate).not.toHaveBeenCalled();

    vi.stubGlobal('navigator', {
      vibrate: () => {
        throw new Error('blocked');
      },
    });
    expect(() => vibrateForCapture()).not.toThrow();

    vi.stubGlobal('navigator', {});
    expect(isHapticsSupported()).toBe(false);
    expect(() => vibrateForCapture()).not.toThrow();
  });
});
