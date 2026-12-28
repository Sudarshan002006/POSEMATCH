import { describe, expect, it, vi } from 'vitest';
import { setTorch, supportsTorch, type TorchTrack } from './torch';

describe('supportsTorch', () => {
  it('is true only when the camera explicitly reports torch: true', () => {
    expect(supportsTorch({ getCapabilities: () => ({ torch: true }) })).toBe(true);
    expect(supportsTorch({ getCapabilities: () => ({ torch: false }) })).toBe(false);
    expect(supportsTorch({ getCapabilities: () => ({ zoom: { min: 1, max: 4 } }) })).toBe(false);
    expect(supportsTorch({ getCapabilities: () => null })).toBe(false);
  });

  it('is false for missing or broken tracks', () => {
    expect(supportsTorch(null)).toBe(false);
    expect(supportsTorch(undefined)).toBe(false);
    expect(supportsTorch({})).toBe(false);
    expect(
      supportsTorch({
        getCapabilities: () => {
          throw new Error('not supported');
        },
      }),
    ).toBe(false);
  });
});

describe('setTorch', () => {
  it('asks the track for the requested torch state via advanced constraints', async () => {
    const applyConstraints = vi.fn().mockResolvedValue(undefined);
    const track: TorchTrack = { getCapabilities: () => ({ torch: true }), applyConstraints };

    await expect(setTorch(track, true)).resolves.toBe(true);
    expect(applyConstraints).toHaveBeenLastCalledWith({ advanced: [{ torch: true }] });

    await expect(setTorch(track, false)).resolves.toBe(true);
    expect(applyConstraints).toHaveBeenLastCalledWith({ advanced: [{ torch: false }] });
  });

  it('resolves false instead of throwing when the camera refuses', async () => {
    const refusing: TorchTrack = {
      applyConstraints: vi.fn().mockRejectedValue(new DOMException('no', 'OverconstrainedError')),
    };
    await expect(setTorch(refusing, true)).resolves.toBe(false);
    await expect(setTorch(null, true)).resolves.toBe(false);
    await expect(setTorch({}, true)).resolves.toBe(false);
  });
});
