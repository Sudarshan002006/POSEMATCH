/**
 * PoseSkeleton - Canvas component for drawing MediaPipe pose landmarks and skeleton.
 *
 * Features:
 *   - Draws 33 MediaPipe body landmarks as joints
 *   - Connects landmarks with anatomically correct skeleton lines
 *   - Supports front-camera mirroring
 *   - Matches the video's object-cover crop so the skeleton stays aligned
 *     with the body for every preview aspect ratio
 *   - Filters low-confidence landmarks
 *   - Handles responsive resizing
 *   - All rendering is transparent so video/preview remains visible
 */

import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { useLayoutEffect, useRef } from 'react';
import { POSE_LANDMARKS } from '../../hooks/usePoseDetection';

// Minimum confidence for a landmark to be drawn
export const MIN_SKELETON_CONFIDENCE = 0.3;

// Skeleton connection pairs (landmark index pairs)
// eslint-disable-next-line react/only-export-components
export const SKELETON_CONNECTIONS: ReadonlyArray<[number, number]> = [
  // Head and neck
  [POSE_LANDMARKS.NOSE, POSE_LANDMARKS.LEFT_EYE_INNER],
  [POSE_LANDMARKS.NOSE, POSE_LANDMARKS.RIGHT_EYE_INNER],
  [POSE_LANDMARKS.LEFT_EYE_INNER, POSE_LANDMARKS.LEFT_EYE],
  [POSE_LANDMARKS.LEFT_EYE, POSE_LANDMARKS.LEFT_EYE_OUTER],
  [POSE_LANDMARKS.LEFT_EYE_OUTER, POSE_LANDMARKS.NOSE],
  [POSE_LANDMARKS.RIGHT_EYE_INNER, POSE_LANDMARKS.RIGHT_EYE],
  [POSE_LANDMARKS.RIGHT_EYE, POSE_LANDMARKS.RIGHT_EYE_OUTER],
  [POSE_LANDMARKS.RIGHT_EYE_OUTER, POSE_LANDMARKS.NOSE],
  [POSE_LANDMARKS.LEFT_EAR, POSE_LANDMARKS.LEFT_EYE_OUTER],
  [POSE_LANDMARKS.RIGHT_EAR, POSE_LANDMARKS.RIGHT_EYE_OUTER],
  [POSE_LANDMARKS.MOUTH_LEFT, POSE_LANDMARKS.NOSE],
  [POSE_LANDMARKS.MOUTH_RIGHT, POSE_LANDMARKS.NOSE],

  // Shoulders and arms
  [POSE_LANDMARKS.LEFT_SHOULDER, POSE_LANDMARKS.RIGHT_SHOULDER],
  [POSE_LANDMARKS.LEFT_SHOULDER, POSE_LANDMARKS.LEFT_ELBOW],
  [POSE_LANDMARKS.LEFT_ELBOW, POSE_LANDMARKS.LEFT_WRIST],
  [POSE_LANDMARKS.LEFT_WRIST, POSE_LANDMARKS.LEFT_PINKY],
  [POSE_LANDMARKS.LEFT_WRIST, POSE_LANDMARKS.LEFT_INDEX],
  [POSE_LANDMARKS.LEFT_WRIST, POSE_LANDMARKS.LEFT_THUMB],
  [POSE_LANDMARKS.RIGHT_SHOULDER, POSE_LANDMARKS.RIGHT_ELBOW],
  [POSE_LANDMARKS.RIGHT_ELBOW, POSE_LANDMARKS.RIGHT_WRIST],
  [POSE_LANDMARKS.RIGHT_WRIST, POSE_LANDMARKS.RIGHT_PINKY],
  [POSE_LANDMARKS.RIGHT_WRIST, POSE_LANDMARKS.RIGHT_INDEX],
  [POSE_LANDMARKS.RIGHT_WRIST, POSE_LANDMARKS.RIGHT_THUMB],
  [POSE_LANDMARKS.LEFT_ELBOW, POSE_LANDMARKS.RIGHT_ELBOW],

  // Torso and hips
  [POSE_LANDMARKS.LEFT_HIP, POSE_LANDMARKS.RIGHT_HIP],
  [POSE_LANDMARKS.LEFT_SHOULDER, POSE_LANDMARKS.LEFT_HIP],
  [POSE_LANDMARKS.RIGHT_SHOULDER, POSE_LANDMARKS.RIGHT_HIP],
  [POSE_LANDMARKS.LEFT_HIP, POSE_LANDMARKS.NOSE],
  [POSE_LANDMARKS.RIGHT_HIP, POSE_LANDMARKS.NOSE],

  // Legs
  [POSE_LANDMARKS.LEFT_HIP, POSE_LANDMARKS.LEFT_KNEE],
  [POSE_LANDMARKS.LEFT_KNEE, POSE_LANDMARKS.LEFT_ANKLE],
  [POSE_LANDMARKS.LEFT_ANKLE, POSE_LANDMARKS.LEFT_HEEL],
  [POSE_LANDMARKS.LEFT_ANKLE, POSE_LANDMARKS.LEFT_FOOT_INDEX],
  [POSE_LANDMARKS.RIGHT_HIP, POSE_LANDMARKS.RIGHT_KNEE],
  [POSE_LANDMARKS.RIGHT_KNEE, POSE_LANDMARKS.RIGHT_ANKLE],
  [POSE_LANDMARKS.RIGHT_ANKLE, POSE_LANDMARKS.RIGHT_HEEL],
  [POSE_LANDMARKS.RIGHT_ANKLE, POSE_LANDMARKS.RIGHT_FOOT_INDEX],
] as const;

// Joint radius in pixels (will be scaled by canvas width)
const JOINT_RADIUS_RATIO = 0.015; // 1.5% of canvas width

// Line width ratio relative to canvas width
const LINE_WIDTH_RATIO = 0.01; // 1% of canvas width

// Stroke color - semi-transparent for visibility
const STROKE_COLOR = 'rgba(100, 150, 255, 0.8)';

// Joint fill color
const FILL_COLOR = 'rgba(100, 150, 255, 0.9)';

export interface PoseSkeletonProps {
  /** Array of 33 MediaPipe pose landmarks in normalized coordinates [0, 1] */
  landmarks: NormalizedLandmark[] | null;
  /** Width of the canvas in CSS pixels */
  width: number;
  /** Height of the canvas in CSS pixels */
  height: number;
  /** Whether to mirror the skeleton (for front camera) */
  mirrored?: boolean;
  /** Visibility of the skeleton layer */
  visible?: boolean;
  /** Width / height of the source video frame (used for object-cover alignment) */
  videoAspectRatio?: number;
}

/**
 * Converts a normalized landmark coordinate (0-1) to canvas coordinates.
 *
 * The live <video> uses CSS `object-cover`, so when the video's aspect ratio
 * differs from the preview stage's shape the centre is cropped and the edges
 * are cut off. Applying the same centred crop here keeps the drawn skeleton
 * aligned with the person instead of drifting off-centre.
 *
 * When mirrored is true, flips the x-coordinate.
 */
// eslint-disable-next-line react/only-export-components
export function landmarkToCanvas(
  landmark: NormalizedLandmark,
  canvasWidth: number,
  canvasHeight: number,
  mirrored: boolean,
  videoAspectRatio?: number,
): { x: number; y: number } {
  let normalizedX = landmark.x;
  let normalizedY = landmark.y;

  if (
    videoAspectRatio &&
    videoAspectRatio > 0 &&
    canvasWidth > 0 &&
    canvasHeight > 0
  ) {
    const stageAspectRatio = canvasWidth / canvasHeight;

    if (videoAspectRatio > stageAspectRatio) {
      // Video is wider than the stage: object-cover trims the left and right.
      const visibleFraction = stageAspectRatio / videoAspectRatio;
      const crop = (1 - visibleFraction) / 2;
      normalizedX = (normalizedX - crop) / visibleFraction;
    } else if (videoAspectRatio < stageAspectRatio) {
      // Video is taller than the stage: object-cover trims the top and bottom.
      const visibleFraction = videoAspectRatio / stageAspectRatio;
      const crop = (1 - visibleFraction) / 2;
      normalizedY = (normalizedY - crop) / visibleFraction;
    }
  }

  let x = normalizedX * canvasWidth;
  const y = normalizedY * canvasHeight;

  if (mirrored) {
    x = canvasWidth - x;
  }

  return { x, y };
}

/**
 * Checks if a landmark should be drawn (has sufficient confidence).
 */
// eslint-disable-next-line react/only-export-components
export function shouldDrawLandmark(landmark: NormalizedLandmark): boolean {
  return (landmark.visibility ?? 0) >= MIN_SKELETON_CONFIDENCE;
}

/**
 * Draws the pose skeleton on the canvas.
 */
function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedLandmark[],
  canvasWidth: number,
  canvasHeight: number,
  mirrored: boolean,
  videoAspectRatio?: number,
): void {
  // Clear canvas
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  // Calculate sizes based on canvas dimensions
  const jointRadius = canvasWidth * JOINT_RADIUS_RATIO;
  const lineWidth = canvasWidth * LINE_WIDTH_RATIO;

  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = STROKE_COLOR;
  ctx.fillStyle = FILL_COLOR;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Draw connections first (so they appear under joints)
  ctx.beginPath();
  for (const [a, b] of SKELETON_CONNECTIONS) {
    const landmarkA = landmarks[a];
    const landmarkB = landmarks[b];

    if (!landmarkA || !landmarkB) continue;
    if (!shouldDrawLandmark(landmarkA) || !shouldDrawLandmark(landmarkB)) continue;

    const posA = landmarkToCanvas(
      landmarkA,
      canvasWidth,
      canvasHeight,
      mirrored,
      videoAspectRatio,
    );
    const posB = landmarkToCanvas(
      landmarkB,
      canvasWidth,
      canvasHeight,
      mirrored,
      videoAspectRatio,
    );

    ctx.moveTo(posA.x, posA.y);
    ctx.lineTo(posB.x, posB.y);
  }
  ctx.stroke();

  // Draw joints
  for (let i = 0; i < 33; i++) {
    const landmark = landmarks[i];
    if (!landmark) continue;
    if (!shouldDrawLandmark(landmark)) continue;

    const pos = landmarkToCanvas(
      landmark,
      canvasWidth,
      canvasHeight,
      mirrored,
      videoAspectRatio,
    );

    ctx.beginPath();
    ctx.arc(pos.x, pos.y, jointRadius, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * PoseSkeleton component for rendering pose landmarks and skeleton on canvas.
 * Redraws whenever landmarks, stage size, mirroring, or crop changes.
 */
export function PoseSkeleton({
  landmarks,
  width,
  height,
  mirrored = false,
  visible = true,
  videoAspectRatio,
}: PoseSkeletonProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    if (!visible) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const cssWidth = rect.width || width;
    const cssHeight = rect.height || height;
    if (cssWidth <= 0 || cssHeight <= 0) return;

    // Match the canvas backing store to device pixels so lines stay sharp on
    // phones, while drawing in CSS pixel coordinates.
    const dpr = window.devicePixelRatio || 1;
    const pixelWidth = Math.max(1, Math.round(cssWidth * dpr));
    const pixelHeight = Math.max(1, Math.round(cssHeight * dpr));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    if (landmarks) {
      drawSkeleton(ctx, landmarks, cssWidth, cssHeight, mirrored, videoAspectRatio);
    }
  }, [landmarks, width, height, mirrored, visible, videoAspectRatio]);

  if (!visible) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  );
}
