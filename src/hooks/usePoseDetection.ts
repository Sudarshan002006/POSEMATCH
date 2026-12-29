/**
 * Pose detection hook: lazy-loads MediaPipe Pose Landmarker and runs real-time
 * detection on the active camera frame.
 *
 * Features:
 *   - Lazy initialization (only when enabled)
 *   - Throttling via requestAnimationFrame
 *   - Landmark data in normalized coordinates (0-1)
 *   - Cleanup on unmount or disable
 *
 * Privacy: All detection is local. No network calls.
 */

import {
  type Landmark,
  type NormalizedLandmark,
  FilesetResolver,
  PoseLandmarker,
  type PoseLandmarkerOptions,
  type PoseLandmarkerResult,
} from '@mediapipe/tasks-vision';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Self-hosted MediaPipe files live under `<vite base>pose-match/mediaPipe/`.
 * Using Vite's BASE_URL means `/POSEMATCH/...` in production and `/...` in
 * `npm run dev` / `npm run dev:https` both resolve correctly.
 */
export function mediaPipeBase(baseUrl: string): string {
  const normalized = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalized}pose-match/mediaPipe/`;
}

const MEDIAPIPE_BASE = mediaPipeBase(import.meta.env.BASE_URL || '/');

// Landmark indices from MediaPipe Pose
export const POSE_LANDMARKS = {
  NOSE: 0,
  LEFT_EYE_INNER: 1,
  LEFT_EYE: 2,
  LEFT_EYE_OUTER: 3,
  RIGHT_EYE_INNER: 4,
  RIGHT_EYE: 5,
  RIGHT_EYE_OUTER: 6,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  MOUTH_LEFT: 9,
  MOUTH_RIGHT: 10,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_PINKY: 17,
  RIGHT_PINKY: 18,
  LEFT_INDEX: 19,
  RIGHT_INDEX: 20,
  LEFT_THUMB: 21,
  RIGHT_THUMB: 22,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_FOOT_INDEX: 31,
  RIGHT_FOOT_INDEX: 32,
} as const;

export type LandmarkIndex = (typeof POSE_LANDMARKS)[keyof typeof POSE_LANDMARKS];

export interface DetectedPose {
  /** Normalized landmarks (x, y in [0,1], z is relative depth) */
  landmarks: NormalizedLandmark[];
  /** World landmarks in meters (relative to hip center) */
  worldLandmarks: Landmark[];
  /** Presence confidence (0-1) */
  presence: number;
  /** Tracking confidence (0-1) */
  tracking: number;
  /** Width / height of the video frame the landmarks came from (undefined if unknown) */
  aspectRatio?: number;
}

export interface UsePoseDetectionResult {
  /** Whether the landmarker is loaded and ready */
  loaded: boolean;
  /** Error message if model failed to load */
  error: string | null;
  /** Current detected pose (null if no detection yet) */
  pose: DetectedPose | null;
  /** Whether detection is currently running */
  active: boolean;
  /** Enable pose detection (triggers model loading) */
  setActive: (active: boolean) => void;
  /** Run detection on a frame timestamp (called by the internal loop) */
  detectFrame: (frameTime: number) => void;
  /** Stop detection and clear the current pose */
  stop: () => void;
}

const DETECTION_THROTTLE_MS = 60; // ~16 FPS max

type RunningMode = NonNullable<PoseLandmarkerOptions['runningMode']>;

/**
 * Creates a MediaPipe Pose Landmarker instance with the self-hosted model.
 * Returns null if model loading fails.
 */
async function createLandmarker(runningMode: RunningMode): Promise<PoseLandmarker | null> {
  try {
    // Load the classic (non-module) wasm loader. On the browser main thread
    // MediaPipe injects this file with a <script> tag, so the ES-module
    // variant (`vision_wasm_module_internal.js`, used only by workers) fails
    // with "Unexpected token 'export'".
    const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_BASE);
    const options: PoseLandmarkerOptions = {
      baseOptions: {
        modelAssetPath: MEDIAPIPE_BASE + 'pose_landmarker_lite.task',
        delegate: 'CPU',
      },
      runningMode,
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    };
    return await PoseLandmarker.createFromOptions(fileset, options);
  } catch (error) {
    console.error('Failed to load MediaPipe pose landmarker:', error);
    return null;
  }
}

/**
 * Converts a MediaPipe PoseLandmarkerResult to our internal DetectedPose format.
 * Uses the official v1.5.0 fields: `landmarks` (NormalizedLandmark[][]) and
 * `worldLandmarks` (Landmark[][]). Returns null when no pose was detected.
 */
export function extractPose(result: PoseLandmarkerResult): DetectedPose | null {
  const landmarks = result.landmarks?.[0];
  if (!landmarks || landmarks.length === 0) return null;

  const worldLandmarks = result.worldLandmarks?.[0] ?? [];
  const visibleSum = landmarks.reduce(
    (sum, landmark) => sum + (landmark.visibility ?? 0),
    0,
  );

  return {
    landmarks,
    worldLandmarks,
    presence: visibleSum / landmarks.length,
    tracking: 1, // VIDEO mode provides tracking confidence implicitly
  };
}

/**
 * Hook for real-time pose detection using MediaPipe Pose Landmarker.
 * Lazy-loads the model when first enabled, cleans up on unmount.
 *
 * Pass the camera's video element ref so the detection loop can read frames.
 */
export function usePoseDetection(
  videoRef?: RefObject<HTMLVideoElement | null>,
): UsePoseDetectionResult {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pose, setPose] = useState<DetectedPose | null>(null);
  const [active, setActiveState] = useState(false);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const activeRef = useRef(false);
  const lastDetectRef = useRef<number>(0);
  const loadTokenRef = useRef(0);
  const loadingRef = useRef(false);

  const stop = useCallback(() => {
    activeRef.current = false;
    setActiveState(false);
    setPose(null);
    // Invalidate any in-flight model load so it cannot start detection later.
    loadTokenRef.current += 1;
    loadingRef.current = false;
  }, []);

  const setActive = useCallback((next: boolean) => {
    if (!next) {
      stop();
      return;
    }

    activeRef.current = true;
    setActiveState(true);

    if (landmarkerRef.current || loadingRef.current) return;

    loadingRef.current = true;
    const token = ++loadTokenRef.current;
    setError(null);

    void createLandmarker('VIDEO').then((landmarker) => {
      loadingRef.current = false;
      if (token !== loadTokenRef.current) {
        // Detection was stopped while the model was loading.
        landmarker?.close();
        return;
      }
      if (landmarker) {
        landmarkerRef.current = landmarker;
        setLoaded(true);
        setError(null);
      } else {
        activeRef.current = false;
        setActiveState(false);
        setError('Failed to load pose detection model.');
      }
    });
  }, [stop]);

  const runDetection = useCallback(
    (frameTime: number) => {
      if (!activeRef.current) return;
      const landmarker = landmarkerRef.current;
      const video = videoRef?.current;
      if (!landmarker || !video || video.readyState < 2) return;
      if (frameTime - lastDetectRef.current < DETECTION_THROTTLE_MS) return;
      lastDetectRef.current = frameTime;
      try {
        const result = landmarker.detectForVideo(video, frameTime);
        const detected = extractPose(result);
        if (detected) {
          detected.aspectRatio =
            video.videoWidth > 0 && video.videoHeight > 0
              ? video.videoWidth / video.videoHeight
              : undefined;
        }
        // Always update, including null, so stale poses/scores are cleared.
        setPose(detected);
      } catch (err) {
        console.error('Pose detection frame failed:', err);
      }
    },
    [videoRef],
  );

  // Run the detection loop while detection is active and the model is loaded.
  useEffect(() => {
    if (!active || !loaded) return;

    let frameId: number | null = null;
    let cancelled = false;

    const tick = (frameTime: number) => {
      if (cancelled) return;
      runDetection(frameTime);
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      if (frameId !== null) cancelAnimationFrame(frameId);
    };
  }, [active, loaded, runDetection]);

  // Cleanup on unmount.
  useEffect(() => {
    return () => {
      activeRef.current = false;
      loadTokenRef.current += 1;
      loadingRef.current = false;
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
        landmarkerRef.current = null;
      }
    };
  }, []);

  return {
    loaded,
    error,
    pose,
    active,
    setActive,
    detectFrame: runDetection,
    stop,
  };
}

/**
 * Extracts pose landmarks from a reference image.
 * Uses an IMAGE-mode landmarker (single-image inference) and cleans it up.
 */
export async function extractLandmarksFromImage(
  image: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
): Promise<NormalizedLandmark[] | null> {
  const landmarker = await createLandmarker('IMAGE');
  if (!landmarker) return null;
  try {
    const result = landmarker.detect(image);
    const pose = extractPose(result);
    return pose?.landmarks ?? null;
  } catch (err) {
    console.error('Image landmark extraction failed:', err);
    return null;
  } finally {
    landmarker.close();
  }
}
