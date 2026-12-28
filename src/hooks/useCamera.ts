import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  cameraDisconnectedError,
  cameraSupportIssue,
  describeCameraError,
  type CameraErrorInfo,
} from '../lib/cameraSupport';
import { setTorch, supportsTorch, type TorchTrack } from '../lib/torch';

export type Facing = 'environment' | 'user';
export type CameraStatus = 'idle' | 'requesting' | 'ready' | 'error';

export interface UseCameraResult {
  /** Attach this to your <video ref={videoRef} /> element. */
  videoRef: RefObject<HTMLVideoElement | null>;
  status: CameraStatus;
  error: CameraErrorInfo | null;
  /** Which lens we are trying to use. Rear ('environment') is the default. */
  facing: Facing;
  /** True when the device reports more than one camera, so the switch button makes sense. */
  hasMultipleCameras: boolean;
  /** True only when the open camera reports torch support. */
  torchSupported: boolean;
  /** True while the torch is switched on. */
  torchOn: boolean;
  retry: () => void;
  switchCamera: () => void;
  toggleTorch: () => void;
}

/* ----------------------------- small helpers ----------------------------- */

function stopTracks(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
}

/**
 * Asks the browser for a camera stream.
 * `ideal` (not `exact`) means "prefer this, but don't fail if it doesn't exist" —
 * so a laptop with only a front webcam still works when we ask for the rear camera.
 */
async function requestStream(facing: Facing): Promise<MediaStream> {
  const constraints: MediaStreamConstraints = {
    audio: false,
    video: {
      facingMode: { ideal: facing },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    },
  };

  try {
    return await navigator.mediaDevices.getUserMedia(constraints);
  } catch (error) {
    // A few browsers reject the ideal width/height combination. Retry with the simplest request.
    if (
      error instanceof DOMException &&
      (error.name === 'OverconstrainedError' || error.name === 'ConstraintNotSatisfiedError')
    ) {
      return navigator.mediaDevices.getUserMedia({ audio: false, video: true });
    }
    throw error;
  }
}

/** Resolves on the next animation frame (~16 ms). */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

/**
 * The <video> element might not be mounted yet when the camera stream arrives
 * (for example right after "Try Again" on the error screen). Wait up to ~1 s for it.
 */
async function waitForVideoElement(
  videoRef: RefObject<HTMLVideoElement | null>,
  isStale: () => boolean,
): Promise<HTMLVideoElement | null> {
  for (let frame = 0; frame < 60; frame++) {
    if (isStale()) return null;
    if (videoRef.current) return videoRef.current;
    await nextFrame();
  }
  return null;
}

/**
 * Starts playback and waits until the video has real frame data.
 * `play()` can reject before the first frame exists on some browsers, so we
 * fall back to waiting for the `loadeddata` event.
 */
async function playVideo(video: HTMLVideoElement): Promise<void> {
  try {
    await video.play();
    return;
  } catch {
    // fall through to the event-based wait below
  }

  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      finish();
      reject(new Error('Camera preview timed out'));
    }, 5000);

    function onLoaded() {
      finish();
      resolve();
    }

    function finish() {
      window.clearTimeout(timer);
      video.removeEventListener('loadeddata', onLoaded);
    }

    video.addEventListener('loadeddata', onLoaded);
    if (video.readyState >= 2) onLoaded();
  });
}

/* --------------------------------- hook ---------------------------------- */

/**
 * Owns the camera hardware for one screen:
 *  - starts the rear camera on mount, exposes retry / switchCamera
 *  - exposes torch controls only when the active camera supports a torch
 *  - releases the camera when the app goes to the background and reopens it on return
 *  - always stops the tracks on unmount (no glowing camera light after you leave)
 */
export function useCamera(): UseCameraResult {
  const videoRef = useRef<HTMLVideoElement>(null);

  const [status, setStatus] = useState<CameraStatus>('idle');
  const [error, setError] = useState<CameraErrorInfo | null>(null);
  const [facing, setFacing] = useState<Facing>('environment');
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  // Refs mirror state so our stable callbacks always read the latest values.
  const statusRef = useRef<CameraStatus>('idle');
  const facingRef = useRef<Facing>('environment');
  const streamRef = useRef<MediaStream | null>(null);
  /** Every request gets a number. If the number changed while we were waiting,
   *  the request is stale (user left, switched camera, retried...) and must be discarded. */
  const requestIdRef = useRef(0);
  const resumeOnVisibleRef = useRef(false);
  const torchTrackRef = useRef<TorchTrack | null>(null);
  const torchOnRef = useRef(false);
  const torchBusyRef = useRef(false);
  /** Removes the `ended` listener from the current video track (if any). */
  const trackEndedCleanupRef = useRef<(() => void) | null>(null);

  const setPhase = useCallback((next: CameraStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  /** Makes every request that is still waiting for the camera resolve as "stale". */
  const invalidatePendingRequests = useCallback(() => {
    requestIdRef.current++;
  }, []);

  /** Forgets torch state (the hardware is stopped or a new camera is opening). */
  const resetTorch = useCallback(() => {
    torchTrackRef.current = null;
    torchOnRef.current = false;
    torchBusyRef.current = false;
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  /** Stops the hardware and detaches the stream from the <video>. */
  const stopStream = useCallback(() => {
    trackEndedCleanupRef.current?.();
    trackEndedCleanupRef.current = null;
    resetTorch();
    const stream = streamRef.current;
    streamRef.current = null;
    if (stream) stopTracks(stream);
    if (videoRef.current) videoRef.current.srcObject = null;
  }, [resetTorch]);

  /** Counts video input devices (only meaningful after permission is granted). */
  const refreshCameraCount = useCallback(async (requestId?: number) => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (requestId !== undefined && requestId !== requestIdRef.current) return;
      const cameraCount = devices.filter((device) => device.kind === 'videoinput').length;
      setHasMultipleCameras(cameraCount > 1);
    } catch {
      // enumerateDevices is optional — if it fails we simply keep the switch button hidden.
    }
  }, []);

  const fail = useCallback(
    (info: CameraErrorInfo) => {
      setError(info);
      setPhase('error');
    },
    [setPhase],
  );

  /** The one function that opens the camera. `nextFacing` is the lens we want. */
  const start = useCallback(
    async (nextFacing: Facing) => {
      const requestId = ++requestIdRef.current;
      const isStale = () => requestId !== requestIdRef.current;

      facingRef.current = nextFacing;
      stopStream();

      const supportIssue = cameraSupportIssue();
      if (supportIssue) {
        fail(supportIssue);
        return;
      }

      setError(null);
      setPhase('requesting');

      let stream: MediaStream;
      try {
        stream = await requestStream(nextFacing);
      } catch (err) {
        if (isStale()) return;
        fail(describeCameraError(err));
        return;
      }

      // A newer request (or unmount) happened while the permission prompt was open.
      if (isStale()) {
        stopTracks(stream);
        return;
      }

      const video = await waitForVideoElement(videoRef, isStale);
      if (!video || isStale()) {
        stopTracks(stream);
        return;
      }

      streamRef.current = stream;
      video.srcObject = stream;

      try {
        await playVideo(video);
      } catch (err) {
        if (isStale()) return;
        stopStream();
        fail(describeCameraError(err));
        return;
      }

      if (isStale()) return; // whoever invalidated us already stopped this stream

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        // If the camera is unplugged or taken by the OS while we use it, say so
        // clearly instead of leaving a frozen frame on screen.
        const handleEnded = () => {
          if (streamRef.current !== stream) return;
          stopStream();
          fail(cameraDisconnectedError());
        };
        videoTrack.addEventListener('ended', handleEnded);
        trackEndedCleanupRef.current = () => videoTrack.removeEventListener('ended', handleEnded);

        torchTrackRef.current = videoTrack as TorchTrack;
        setTorchSupported(supportsTorch(videoTrack as TorchTrack));
      }

      setPhase('ready');
      void refreshCameraCount(requestId);
    },
    [fail, refreshCameraCount, setPhase, stopStream],
  );

  const retry = useCallback(() => {
    void start(facingRef.current);
  }, [start]);

  const switchCamera = useCallback(() => {
    if (statusRef.current !== 'ready') return; // ignore double taps while the camera is opening
    const next: Facing = facingRef.current === 'environment' ? 'user' : 'environment';
    facingRef.current = next;
    setFacing(next);
    void start(next);
  }, [start]);

  const toggleTorch = useCallback(() => {
    const track = torchTrackRef.current;
    if (!track || statusRef.current !== 'ready' || torchBusyRef.current) return;
    const next = !torchOnRef.current;
    torchBusyRef.current = true;
    void setTorch(track, next).then((ok) => {
      torchBusyRef.current = false;
      // Camera may have stopped or switched while the constraint was applying.
      if (torchTrackRef.current !== track) return;
      if (ok) {
        torchOnRef.current = next;
        setTorchOn(next);
      }
    });
  }, []);

  useEffect(() => {
    // Defer the first request by one tick. In development, React StrictMode runs
    // effects twice (mount → cleanup → mount); this way the camera opens only once.
    const kickoff = window.setTimeout(() => {
      void start(facingRef.current);
    }, 0);

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        // Background: free the camera (battery, privacy, other apps can use it).
        if (statusRef.current === 'ready' || statusRef.current === 'requesting') {
          resumeOnVisibleRef.current = true;
          invalidatePendingRequests();
          stopStream();
          setPhase('idle');
        }
      } else if (resumeOnVisibleRef.current) {
        // Foreground again: reopen the camera we closed a moment ago.
        resumeOnVisibleRef.current = false;
        void start(facingRef.current);
      }
    };

    const handleDeviceChange = () => {
      if (statusRef.current === 'ready') void refreshCameraCount();
    };

    const mediaDevices = navigator.mediaDevices;
    document.addEventListener('visibilitychange', handleVisibility);
    // Optional chaining: very old Safari lacks addEventListener on MediaDevices.
    mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);

    return () => {
      window.clearTimeout(kickoff);
      document.removeEventListener('visibilitychange', handleVisibility);
      mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
      resumeOnVisibleRef.current = false;
      invalidatePendingRequests();
      stopStream();
    };
  }, [invalidatePendingRequests, refreshCameraCount, setPhase, start, stopStream]);

  return {
    videoRef,
    status,
    error,
    facing,
    hasMultipleCameras,
    torchSupported,
    torchOn,
    retry,
    switchCamera,
    toggleTorch,
  };
}
