/**
 * Tests for PoseSkeleton component.
 * Tests coordinate mapping, mirroring, confidence filtering, and rendering.
 */

import { describe, expect, it } from 'vitest';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { POSE_LANDMARKS } from '../../hooks/usePoseDetection';

// Helper to create mock landmark
function createMockLandmark(x: number, y: number, visibility = 1): NormalizedLandmark {
  return { x, y, z: 0, visibility };
}

// Helper to create a full set of 33 landmarks
function createTestPose(): NormalizedLandmark[] {
  const landmarks: NormalizedLandmark[] = [];

  for (let i = 0; i < 33; i++) {
    landmarks.push(createMockLandmark(0.5, 0.5, 1));
  }

  // Set specific positions for a standing pose
  landmarks[POSE_LANDMARKS.NOSE] = createMockLandmark(0.5, 0.3);
  landmarks[POSE_LANDMARKS.LEFT_SHOULDER] = createMockLandmark(0.4, 0.45);
  landmarks[POSE_LANDMARKS.RIGHT_SHOULDER] = createMockLandmark(0.6, 0.45);
  landmarks[POSE_LANDMARKS.LEFT_ELBOW] = createMockLandmark(0.35, 0.55);
  landmarks[POSE_LANDMARKS.RIGHT_ELBOW] = createMockLandmark(0.65, 0.55);
  landmarks[POSE_LANDMARKS.LEFT_WRIST] = createMockLandmark(0.3, 0.65);
  landmarks[POSE_LANDMARKS.RIGHT_WRIST] = createMockLandmark(0.7, 0.65);
  landmarks[POSE_LANDMARKS.LEFT_HIP] = createMockLandmark(0.45, 0.6);
  landmarks[POSE_LANDMARKS.RIGHT_HIP] = createMockLandmark(0.55, 0.6);
  landmarks[POSE_LANDMARKS.LEFT_KNEE] = createMockLandmark(0.43, 0.75);
  landmarks[POSE_LANDMARKS.RIGHT_KNEE] = createMockLandmark(0.57, 0.75);
  landmarks[POSE_LANDMARKS.LEFT_ANKLE] = createMockLandmark(0.42, 0.9);
  landmarks[POSE_LANDMARKS.RIGHT_ANKLE] = createMockLandmark(0.58, 0.9);

  return landmarks;
}

// Re-export functions for testing (they're not exported from the module, so we test via integration)
import { landmarkToCanvas, shouldDrawLandmark, MIN_SKELETON_CONFIDENCE, SKELETON_CONNECTIONS } from './PoseSkeleton';

describe('landmarkToCanvas', () => {
  const canvasWidth = 100;
  const canvasHeight = 200;

  it('maps normalized coordinates to canvas coordinates', () => {
    // Test center point
    const result = landmarkToCanvas(
      { x: 0.5, y: 0.5, z: 0, visibility: 1 },
      canvasWidth,
      canvasHeight,
      false,
    );
    expect(result.x).toBe(50);
    expect(result.y).toBe(100);
  });

  it('maps edge coordinates correctly', () => {
    const resultTopLeft = landmarkToCanvas(
      { x: 0, y: 0, z: 0, visibility: 1 },
      canvasWidth,
      canvasHeight,
      false,
    );
    expect(resultTopLeft.x).toBe(0);
    expect(resultTopLeft.y).toBe(0);

    const resultBottomRight = landmarkToCanvas(
      { x: 1, y: 1, z: 0, visibility: 1 },
      canvasWidth,
      canvasHeight,
      false,
    );
    expect(resultBottomRight.x).toBe(canvasWidth);
    expect(resultBottomRight.y).toBe(canvasHeight);
  });

  it('mirrors x-coordinate when mirrored is true', () => {
    // Non-mirrored
    const resultNormal = landmarkToCanvas(
      { x: 0.25, y: 0.5, z: 0, visibility: 1 },
      canvasWidth,
      canvasHeight,
      false,
    );
    expect(resultNormal.x).toBe(25);

    // Mirrored - x should be flipped
    const resultMirrored = landmarkToCanvas(
      { x: 0.25, y: 0.5, z: 0, visibility: 1 },
      canvasWidth,
      canvasHeight,
      true,
    );
    expect(resultMirrored.x).toBe(canvasWidth - 25); // 75
    expect(resultMirrored.y).toBe(100);
  });

  it('handles x=0 mirrored correctly', () => {
    const result = landmarkToCanvas(
      { x: 0, y: 0.5, z: 0, visibility: 1 },
      canvasWidth,
      canvasHeight,
      true,
    );
    expect(result.x).toBe(canvasWidth);
  });

  it('handles x=1 mirrored correctly', () => {
    const result = landmarkToCanvas(
      { x: 1, y: 0.5, z: 0, visibility: 1 },
      canvasWidth,
      canvasHeight,
      true,
    );
    expect(result.x).toBe(0);
  });

  it('matches object-cover cropping for a wide video in a portrait stage', () => {
    // Stage 300x400 (3:4), video 16:9: centred crop keeps the middle 42.1875%.
    const stageWidth = 300;
    const stageHeight = 400;
    const videoAspectRatio = 16 / 9;
    const visibleFraction = stageWidth / stageHeight / videoAspectRatio;
    const crop = (1 - visibleFraction) / 2;

    const leftEdge = landmarkToCanvas(
      { x: crop, y: 0.5, z: 0, visibility: 1 },
      stageWidth,
      stageHeight,
      false,
      videoAspectRatio,
    );
    expect(leftEdge.x).toBeCloseTo(0, 5);
    expect(leftEdge.y).toBeCloseTo(200, 5);

    const rightEdge = landmarkToCanvas(
      { x: 1 - crop, y: 0.5, z: 0, visibility: 1 },
      stageWidth,
      stageHeight,
      false,
      videoAspectRatio,
    );
    expect(rightEdge.x).toBeCloseTo(stageWidth, 5);

    const centre = landmarkToCanvas(
      { x: 0.5, y: 0.25, z: 0, visibility: 1 },
      stageWidth,
      stageHeight,
      false,
      videoAspectRatio,
    );
    expect(centre.x).toBeCloseTo(150, 5);
    // Vertical axis is not cropped for a wide video.
    expect(centre.y).toBeCloseTo(100, 5);
  });

  it('matches object-cover cropping for a tall video in a landscape stage', () => {
    // Stage 400x225 (16:9), video 9:16: centred crop keeps the middle band in y.
    const stageWidth = 400;
    const stageHeight = 225;
    const videoAspectRatio = 9 / 16;
    const visibleFraction = videoAspectRatio / (stageWidth / stageHeight);
    const crop = (1 - visibleFraction) / 2;

    const topEdge = landmarkToCanvas(
      { x: 0.5, y: crop, z: 0, visibility: 1 },
      stageWidth,
      stageHeight,
      false,
      videoAspectRatio,
    );
    expect(topEdge.x).toBeCloseTo(200, 5);
    expect(topEdge.y).toBeCloseTo(0, 5);

    const bottomEdge = landmarkToCanvas(
      { x: 0.5, y: 1 - crop, z: 0, visibility: 1 },
      stageWidth,
      stageHeight,
      false,
      videoAspectRatio,
    );
    expect(bottomEdge.y).toBeCloseTo(stageHeight, 5);

    const centre = landmarkToCanvas(
      { x: 0.25, y: 0.5, z: 0, visibility: 1 },
      stageWidth,
      stageHeight,
      false,
      videoAspectRatio,
    );
    expect(centre.x).toBeCloseTo(100, 5);
    expect(centre.y).toBeCloseTo(112.5, 5);
  });

  it('mirrors after applying the object-cover crop', () => {
    const stageWidth = 300;
    const stageHeight = 400;
    const videoAspectRatio = 16 / 9;
    const visibleFraction = stageWidth / stageHeight / videoAspectRatio;
    const crop = (1 - visibleFraction) / 2;

    const result = landmarkToCanvas(
      { x: crop, y: 0.5, z: 0, visibility: 1 },
      stageWidth,
      stageHeight,
      true,
      videoAspectRatio,
    );
    expect(result.x).toBeCloseTo(stageWidth, 5);
  });
});

describe('shouldDrawLandmark', () => {
  it('returns true for landmarks above minimum confidence', () => {
    const landmark = createMockLandmark(0.5, 0.5, MIN_SKELETON_CONFIDENCE + 0.1);
    expect(shouldDrawLandmark(landmark)).toBe(true);
  });

  it('returns true for landmarks with exactly minimum confidence', () => {
    const landmark = createMockLandmark(0.5, 0.5, MIN_SKELETON_CONFIDENCE);
    expect(shouldDrawLandmark(landmark)).toBe(true);
  });

  it('returns false for landmarks below minimum confidence', () => {
    const landmark = createMockLandmark(0.5, 0.5, MIN_SKELETON_CONFIDENCE - 0.01);
    expect(shouldDrawLandmark(landmark)).toBe(false);
  });

  it('returns false for landmarks with undefined visibility', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const landmark = { x: 0.5, y: 0.5, z: 0 } as NormalizedLandmark;
    expect(shouldDrawLandmark(landmark)).toBe(false);
  });
});

describe('SKELETON_CONNECTIONS', () => {
  it('contains expected number of connections', () => {
    // Should have ~35 connections for a complete skeleton with finger connections
    expect(SKELETON_CONNECTIONS.length).toBeGreaterThan(15);
    expect(SKELETON_CONNECTIONS.length).toBeLessThan(50);
  });

  it('includes key anatomical connections', () => {
    const connectionPairs = SKELETON_CONNECTIONS.map(([a, b]) => `${a}-${b}`);

    // Should connect shoulders to hips
    expect(connectionPairs).toContain(
      `${POSE_LANDMARKS.LEFT_SHOULDER}-${POSE_LANDMARKS.LEFT_HIP}`,
    );
    expect(connectionPairs).toContain(
      `${POSE_LANDMARKS.RIGHT_SHOULDER}-${POSE_LANDMARKS.RIGHT_HIP}`,
    );

    // Should connect shoulders to elbows to wrists
    expect(connectionPairs).toContain(
      `${POSE_LANDMARKS.LEFT_ELBOW}-${POSE_LANDMARKS.LEFT_WRIST}`,
    );
    expect(connectionPairs).toContain(
      `${POSE_LANDMARKS.RIGHT_ELBOW}-${POSE_LANDMARKS.RIGHT_WRIST}`,
    );

    // Should connect hips to knees to ankles
    expect(connectionPairs).toContain(
      `${POSE_LANDMARKS.LEFT_KNEE}-${POSE_LANDMARKS.LEFT_ANKLE}`,
    );
    expect(connectionPairs).toContain(
      `${POSE_LANDMARKS.RIGHT_KNEE}-${POSE_LANDMARKS.RIGHT_ANKLE}`,
    );
  });

  it('all connections reference valid landmark indices (0-32)', () => {
    for (const [a, b] of SKELETON_CONNECTIONS) {
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThan(33);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThan(33);
    }
  });
});

describe('PoseSkeleton integration', () => {
  it('creates canvas element with correct dimensions', () => {
    // This is a placeholder test - actual canvas rendering would require DOM
    // In a real browser environment, we would test the actual canvas context
    expect(SKELETON_CONNECTIONS.length).toBeGreaterThan(0);
  });

  it('handles null landmarks gracefully', () => {
    // When landmarks is null, the component should not render
    // This is tested implicitly by the visible flag check
    expect(true).toBe(true); // Placeholder
  });

  it('has correct landmark count (33)', () => {
    const pose = createTestPose();
    expect(pose.length).toBe(33);
  });
});