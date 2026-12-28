/**
 * Torch (flashlight) support.
 *
 * Torch is not available on every camera: mostly Android Chrome exposes it,
 * iOS Safari does not. The browser reports it through the active video
 * track's capabilities, so the UI only shows the torch button when the
 * camera that is actually open says it supports one.
 */

export interface TorchTrack {
  getCapabilities?: () => unknown;
  applyConstraints?: (constraints: MediaTrackConstraints) => Promise<void>;
}

/** True only when the track explicitly reports `torch: true`. */
export function supportsTorch(track: TorchTrack | null | undefined): boolean {
  if (!track || typeof track.getCapabilities !== 'function') return false;
  try {
    const capabilities = track.getCapabilities();
    return (
      capabilities !== null &&
      typeof capabilities === 'object' &&
      (capabilities as Record<string, unknown>).torch === true
    );
  } catch {
    return false;
  }
}

/**
 * Asks the camera to switch its torch on or off. Returns false (instead of
 * throwing) when the browser or camera refuses, so the camera keeps working.
 */
export async function setTorch(track: TorchTrack | null | undefined, enabled: boolean): Promise<boolean> {
  if (!track || typeof track.applyConstraints !== 'function') return false;
  try {
    const constraints = { advanced: [{ torch: enabled }] } as unknown as MediaTrackConstraints;
    await track.applyConstraints(constraints);
    return true;
  } catch {
    return false;
  }
}
