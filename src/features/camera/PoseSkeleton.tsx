/**
 * PoseSkeleton - Canvas component for drawing MediaPipe pose landmarks and skeleton.
 *
 * Features:
 *   - Draws 33 MediaPipe body landmarks as joints
 *   - Connects landmarks with anatomically correct skeleton lines
 *   - Supports front-camera mirroring
 *   - Filters low-confidence landmarks
 *   - Handles responsive resizing
 *   - All rendering is transparent so video/preview remains visible
 */

import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { useEffect, useLayoutEffect, useRef } from 'react';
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
}

/**
 * Converts a normalized landmark coordinate (0-1) to canvas coordinates.
 * When mirrored is true, flips the x-coordinate.
 */
// eslint-disable-next-line react/only-export-components
export function landmarkToCanvas(
  landmark: NormalizedLandmark,
  canvasWidth: number,
  canvasHeight: number,
  mirrored: boolean,
): { x: number; y: number } {
  // MediaPipe normalized coords: x and y are in [0, 1]
  // x increases from left to right, y increases from top to bottom
  let x = landmark.x * canvasWidth;
  const y = landmark.y * canvasHeight;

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

    const posA = landmarkToCanvas(landmarkA, canvasWidth, canvasHeight, mirrored);
    const posB = landmarkToCanvas(landmarkB, canvasWidth, canvasHeight, mirrored);

    ctx.moveTo(posA.x, posA.y);
    ctx.lineTo(posB.x, posB.y);
  }
  ctx.stroke();

  // Draw joints
  for (let i = 0; i < 33; i++) {
    const landmark = landmarks[i];
    if (!landmark) continue;
    if (!shouldDrawLandmark(landmark)) continue;

    const pos = landmarkToCanvas(landmark, canvasWidth, canvasHeight, mirrored);

    ctx.beginPath();
    ctx.arc(pos.x, pos.y, jointRadius, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * PoseSkeleton component for rendering pose landmarks and skeleton on canvas.
 * Uses useRef for the canvas and draws on each render with updated landmarks.
 */
export function PoseSkeleton({
  landmarks,
  width,
  height,
  mirrored = false,
  visible = true,
}: PoseSkeletonProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Store last draw parameters to avoid unnecessary redraws
  const lastDrawRef = useRef<{
    width: number;
    height: number;
    mirrored: boolean;
    visible: boolean;
  } | null>(null);

  // Handle canvas resize with proper cleanup
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size (use actual pixel dimensions, not CSS)
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.scale(dpr, dpr);

    // Check if we need to redraw (size or props changed)
    const needsRedraw =
      !lastDrawRef.current ||
      lastDrawRef.current.width !== width ||
      lastDrawRef.current.height !== height ||
      lastDrawRef.current.mirrored !== mirrored ||
      lastDrawRef.current.visible !== visible;

    if (needsRedraw && visible && landmarks) {
      drawSkeleton(ctx, landmarks, rect.width, rect.height, mirrored);
    }

    lastDrawRef.current = { width, height, mirrored, visible };
  }, [width, height, mirrored, visible, landmarks]);

  // Draw when landmarks or visibility changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();

    if (visible && landmarks) {
      drawSkeleton(ctx, landmarks, rect.width, rect.height, mirrored);
    } else if (!visible) {
      ctx.clearRect(0, 0, rect.width, rect.height);
    }
  }, [landmarks, visible, mirrored]);

  if (!visible) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="absolute inset-0 pointer-events-none"
      aria-hidden="true"
    />
  );
}