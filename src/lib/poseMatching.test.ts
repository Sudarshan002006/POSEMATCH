/**
 * Tests for pose matching library (joint-angle based comparison).
 */

import { describe, expect, it } from 'vitest';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import {
  ANGLE_DEADBAND_DEG,
  ANGLE_THRESHOLD,
  JOINT_WEIGHTS,
  MIN_LANDMARK_CONFIDENCE,
  MIN_RELIABLE_LANDMARKS,
  calculateJointAngles,
  comparePoses,
  generateFeedback,
  mirrorLandmarks,
  normalizeLandmarks,
} from './poseMatching';
import { POSE_LANDMARKS } from '../hooks/usePoseDetection';

// --- Test helpers ---------------------------------------------------------

function lm(x: number, y: number, visibility = 1): NormalizedLandmark {
  return { x, y, z: 0, visibility };
}

/**
 * Standing, front-facing pose. With aspect ratio 1 all angles are exact:
 *   shoulders 0° (arms down), elbows 180°, hips 180°, knees 180°, torso lean 0°.
 */
function createStandingPose(): NormalizedLandmark[] {
  const pose: NormalizedLandmark[] = Array.from({ length: 33 }, () => lm(0.5, 0.5));
  pose[POSE_LANDMARKS.NOSE] = lm(0.5, 0.25);
  pose[POSE_LANDMARKS.LEFT_SHOULDER] = lm(0.4, 0.4);
  pose[POSE_LANDMARKS.RIGHT_SHOULDER] = lm(0.6, 0.4);
  pose[POSE_LANDMARKS.LEFT_ELBOW] = lm(0.4, 0.5);
  pose[POSE_LANDMARKS.RIGHT_ELBOW] = lm(0.6, 0.5);
  pose[POSE_LANDMARKS.LEFT_WRIST] = lm(0.4, 0.6);
  pose[POSE_LANDMARKS.RIGHT_WRIST] = lm(0.6, 0.6);
  pose[POSE_LANDMARKS.LEFT_HIP] = lm(0.4, 0.6);
  pose[POSE_LANDMARKS.RIGHT_HIP] = lm(0.6, 0.6);
  pose[POSE_LANDMARKS.LEFT_KNEE] = lm(0.4, 0.75);
  pose[POSE_LANDMARKS.RIGHT_KNEE] = lm(0.6, 0.75);
  pose[POSE_LANDMARKS.LEFT_ANKLE] = lm(0.4, 0.9);
  pose[POSE_LANDMARKS.RIGHT_ANKLE] = lm(0.6, 0.9);
  return pose;
}

function withLeftArmRaised(): NormalizedLandmark[] {
  const pose = createStandingPose();
  pose[POSE_LANDMARKS.LEFT_ELBOW] = lm(0.4, 0.3);
  pose[POSE_LANDMARKS.LEFT_WRIST] = lm(0.4, 0.2);
  return pose;
}

function withLeftArmHorizontal(): NormalizedLandmark[] {
  const pose = createStandingPose();
  pose[POSE_LANDMARKS.LEFT_ELBOW] = lm(0.3, 0.4);
  pose[POSE_LANDMARKS.LEFT_WRIST] = lm(0.2, 0.4);
  return pose;
}

/** Left elbow bent to 90° (upper arm still down). */
function withLeftElbowBent90(): NormalizedLandmark[] {
  const pose = createStandingPose();
  pose[POSE_LANDMARKS.LEFT_WRIST] = lm(0.5, 0.5);
  return pose;
}

/** Left elbow bent to 120° (60° away from straight). */
function withLeftElbowBent120(): NormalizedLandmark[] {
  const pose = createStandingPose();
  pose[POSE_LANDMARKS.LEFT_WRIST] = lm(0.4866, 0.55);
  return pose;
}

/** Right elbow bent to 90°. */
function withRightElbowBent90(): NormalizedLandmark[] {
  const pose = createStandingPose();
  pose[POSE_LANDMARKS.RIGHT_WRIST] = lm(0.5, 0.5);
  return pose;
}

/** Left knee bent to 90°. */
function withLeftKneeBent90(): NormalizedLandmark[] {
  const pose = createStandingPose();
  pose[POSE_LANDMARKS.LEFT_ANKLE] = lm(0.5, 0.75);
  return pose;
}

/** Left thigh raised horizontally from the hip (hip joint 90°, knee straight). */
function withLeftLegRaised(): NormalizedLandmark[] {
  const pose = createStandingPose();
  pose[POSE_LANDMARKS.LEFT_KNEE] = lm(0.5, 0.6);
  pose[POSE_LANDMARKS.LEFT_ANKLE] = lm(0.6, 0.6);
  return pose;
}

/**
 * Torso leaning 30° from vertical: the shoulder line is shifted sideways so the
 * hip-midpoint -> shoulder-midpoint line is 30° off vertical, while the limbs
 * stay in their standing orientation (so hip joint angles also change by 30°).
 */
function withTorsoLean30(): NormalizedLandmark[] {
  const pose = createStandingPose();
  const shift = 0.1;
  const shoulderY = 0.6 - shift / Math.tan(Math.PI / 6);
  pose[POSE_LANDMARKS.LEFT_SHOULDER] = lm(0.4 + shift, shoulderY);
  pose[POSE_LANDMARKS.RIGHT_SHOULDER] = lm(0.6 + shift, shoulderY);
  return pose;
}

/**
 * Reflect x around 0.5 without swapping labels. This is what happens to landmark
 * coordinates when a front-camera preview is shown mirrored: anatomical left/right
 * labels stay attached to the same body parts.
 */
function flipX(pose: NormalizedLandmark[]): NormalizedLandmark[] {
  return pose.map((p) => ({ ...p, x: 1 - p.x }));
}

/** Very different pose: arms overhead and a deep squat with bent knees. */
function createVeryDifferentPose(): NormalizedLandmark[] {
  const pose = withLeftArmRaised();
  pose[POSE_LANDMARKS.RIGHT_ELBOW] = lm(0.6, 0.3);
  pose[POSE_LANDMARKS.RIGHT_WRIST] = lm(0.6, 0.2);
  pose[POSE_LANDMARKS.LEFT_KNEE] = lm(0.3, 0.68);
  pose[POSE_LANDMARKS.LEFT_ANKLE] = lm(0.4, 0.75);
  pose[POSE_LANDMARKS.RIGHT_KNEE] = lm(0.7, 0.68);
  pose[POSE_LANDMARKS.RIGHT_ANKLE] = lm(0.6, 0.75);
  return pose;
}

/**
 * Build the same physical pose in an image with the given width/height aspect.
 * Physical coordinates are in height units; x is centered in the image.
 * Left arm is diagonal (45° from vertical) so aspect ratio affects the angle
 * if x/y are compared without scaling x by the aspect ratio.
 */
function createPhysicalPose(aspect: number): NormalizedLandmark[] {
  const pose: NormalizedLandmark[] = Array.from({ length: 33 }, () => lm(0.5, 0.5));
  const set = (index: number, offsetX: number, y: number) => {
    pose[index] = lm((aspect / 2 + offsetX) / aspect, y);
  };
  set(POSE_LANDMARKS.LEFT_SHOULDER, -0.1, 0.4);
  set(POSE_LANDMARKS.RIGHT_SHOULDER, 0.1, 0.4);
  set(POSE_LANDMARKS.LEFT_ELBOW, -0.2, 0.5);
  set(POSE_LANDMARKS.LEFT_WRIST, -0.3, 0.6);
  set(POSE_LANDMARKS.RIGHT_ELBOW, 0.1, 0.5);
  set(POSE_LANDMARKS.RIGHT_WRIST, 0.1, 0.6);
  set(POSE_LANDMARKS.LEFT_HIP, -0.1, 0.6);
  set(POSE_LANDMARKS.RIGHT_HIP, 0.1, 0.6);
  set(POSE_LANDMARKS.LEFT_KNEE, -0.1, 0.75);
  set(POSE_LANDMARKS.RIGHT_KNEE, 0.1, 0.75);
  set(POSE_LANDMARKS.LEFT_ANKLE, -0.1, 0.9);
  set(POSE_LANDMARKS.RIGHT_ANKLE, 0.1, 0.9);
  return pose;
}

// --- normalizeLandmarks ---------------------------------------------------

describe('normalizeLandmarks', () => {
  it('returns normalized landmarks with hip-centered origin', () => {
    const pose = createStandingPose();
    const normalized = normalizeLandmarks(pose);

    expect(normalized.scale).toBeGreaterThan(0);
    expect(normalized.landmarks).toHaveLength(33);

    const midHip = {
      x:
        (normalized.landmarks[POSE_LANDMARKS.LEFT_HIP].x +
          normalized.landmarks[POSE_LANDMARKS.RIGHT_HIP].x) /
        2,
      y:
        (normalized.landmarks[POSE_LANDMARKS.LEFT_HIP].y +
          normalized.landmarks[POSE_LANDMARKS.RIGHT_HIP].y) /
        2,
    };
    expect(Math.abs(midHip.x)).toBeLessThan(0.3);
    expect(Math.abs(midHip.y)).toBeLessThan(0.3);
  });

  it('preserves landmark indices and visibility', () => {
    const pose = createStandingPose();
    const normalized = normalizeLandmarks(pose);

    expect(normalized.landmarks[POSE_LANDMARKS.NOSE]).toBeDefined();
    expect(normalized.landmarks[POSE_LANDMARKS.LEFT_HIP]).toBeDefined();
    expect(normalized.landmarks[POSE_LANDMARKS.RIGHT_ANKLE]).toBeDefined();
  });

  it('keeps varying visibility values', () => {
    const pose = createStandingPose();
    pose[POSE_LANDMARKS.LEFT_WRIST].visibility = 0.1;

    const normalized = normalizeLandmarks(pose);

    expect(normalized.landmarks[POSE_LANDMARKS.LEFT_WRIST].visibility).toBe(0.1);
  });
});

// --- calculateJointAngles -------------------------------------------------

describe('calculateJointAngles', () => {
  it('computes all joint angles for a standing pose', () => {
    const angles = calculateJointAngles(createStandingPose());

    expect(angles.leftShoulder).toBeCloseTo(0, 1);
    expect(angles.rightShoulder).toBeCloseTo(0, 1);
    expect(angles.leftElbow).toBeCloseTo(180, 1);
    expect(angles.rightElbow).toBeCloseTo(180, 1);
    expect(angles.leftHip).toBeCloseTo(180, 1);
    expect(angles.rightHip).toBeCloseTo(180, 1);
    expect(angles.leftKnee).toBeCloseTo(180, 1);
    expect(angles.rightKnee).toBeCloseTo(180, 1);
    expect(angles.torsoLean).toBeCloseTo(0, 1);
  });

  it('detects a 90° shoulder angle when the left arm is horizontal', () => {
    const angles = calculateJointAngles(withLeftArmHorizontal());
    expect(angles.leftShoulder).toBeCloseTo(90, 1);
    expect(angles.rightShoulder).toBeCloseTo(0, 1);
  });

  it('detects a 180° shoulder angle when the left arm is overhead', () => {
    const angles = calculateJointAngles(withLeftArmRaised());
    expect(angles.leftShoulder).toBeCloseTo(180, 1);
  });

  it('detects a 90° left elbow bend without changing the shoulder angle', () => {
    const angles = calculateJointAngles(withLeftElbowBent90());
    expect(angles.leftElbow).toBeCloseTo(90, 1);
    expect(angles.leftShoulder).toBeCloseTo(0, 1);
    expect(angles.rightElbow).toBeCloseTo(180, 1);
  });

  it('detects a 90° right elbow bend', () => {
    const angles = calculateJointAngles(withRightElbowBent90());
    expect(angles.rightElbow).toBeCloseTo(90, 1);
    expect(angles.leftElbow).toBeCloseTo(180, 1);
  });

  it('detects a 90° knee bend and keeps the hip straight', () => {
    const angles = calculateJointAngles(withLeftKneeBent90());
    expect(angles.leftKnee).toBeCloseTo(90, 1);
    expect(angles.leftHip).toBeCloseTo(180, 1);
  });

  it('detects a 90° hip angle when the left leg is raised', () => {
    const angles = calculateJointAngles(withLeftLegRaised());
    expect(angles.leftHip).toBeCloseTo(90, 1);
    expect(angles.leftKnee).toBeCloseTo(180, 1);
  });

  it('detects torso lean (30°)', () => {
    const angles = calculateJointAngles(withTorsoLean30());
    expect(angles.torsoLean).toBeCloseTo(30, 1);
  });

  it('returns null only for joints whose landmarks are low-confidence', () => {
    const pose = createStandingPose();
    pose[POSE_LANDMARKS.LEFT_WRIST].visibility = MIN_LANDMARK_CONFIDENCE - 0.1;

    const angles = calculateJointAngles(pose);

    expect(angles.leftElbow).toBeNull();
    expect(angles.rightElbow).toBeCloseTo(180, 1);
    expect(angles.leftShoulder).toBeCloseTo(0, 1);
    expect(angles.leftKnee).toBeCloseTo(180, 1);
  });

  it('handles missing entries without throwing', () => {
    const pose = createStandingPose();
    (pose as Array<NormalizedLandmark | undefined>)[POSE_LANDMARKS.LEFT_ELBOW] = undefined;

    let angles: ReturnType<typeof calculateJointAngles> | undefined;
    expect(() => {
      angles = calculateJointAngles(pose);
    }).not.toThrow();

    // left elbow and left shoulder use the missing elbow
    expect(angles?.leftElbow).toBeNull();
    expect(angles?.leftShoulder).toBeNull();
    expect(angles?.rightElbow).toBeCloseTo(180, 1);
  });

  it('returns null angles for all-zero visibility landmarks', () => {
    const pose = createStandingPose().map((p) => ({ ...p, visibility: 0 }));
    const angles = calculateJointAngles(pose);
    expect(Object.values(angles).every((value) => value === null)).toBe(true);
  });

  it('uses the aspect ratio when computing angles', () => {
    const portrait = createPhysicalPose(3 / 4);
    const landscape = createPhysicalPose(16 / 9);

    expect(calculateJointAngles(portrait, 3 / 4).leftShoulder).toBeCloseTo(45, 1);
    expect(calculateJointAngles(landscape, 16 / 9).leftShoulder).toBeCloseTo(45, 1);

    // Without the aspect ratio the normalized x/y axes are treated as square
    expect(calculateJointAngles(portrait).leftShoulder).toBeCloseTo(53.13, 1);
    expect(calculateJointAngles(landscape).leftShoulder).toBeCloseTo(29.36, 1);
  });
});

// --- comparePoses ---------------------------------------------------------

describe('comparePoses', () => {
  it('returns 100 for identical poses', () => {
    const pose = createStandingPose();
    const result = comparePoses(pose, pose);

    expect(result.score).toBe(100);
    expect(result.isMatched).toBe(true);
    expect(result.reliableLandmarkCount).toBe(33);
    expect(result.comparableJointCount).toBe(9);
    expect(result.maxAngleDiff).toBeCloseTo(0, 1);
  });

  it('returns a lower score for significantly different poses', () => {
    const standing = createStandingPose();
    const different = createVeryDifferentPose();

    const result = comparePoses(different, standing);

    expect(result.score).not.toBeNull();
    expect(result.score!).toBeLessThan(50);
    expect(result.isMatched).toBe(false);
    // arms overhead (both shoulders) and squat (both hips + knees) differ
    expect(result.jointDeltas?.leftShoulder?.diff).toBeGreaterThan(90);
    expect(result.jointDeltas?.leftHip?.diff).toBeGreaterThan(40);
    expect(result.jointDeltas?.leftKnee?.diff).toBeGreaterThan(90);
  });

  it('scores a single bent elbow below "matched" and above a full mismatch', () => {
    const standing = createStandingPose();
    const bent = withLeftElbowBent90();

    const result = comparePoses(bent, standing);

    expect(result.score).not.toBeNull();
    expect(result.score!).toBeLessThan(85);
    expect(result.score!).toBeGreaterThan(50);
    expect(result.isMatched).toBe(false);
    expect(result.differingRegion).toBe('leftArm');
    expect(result.jointDeltas?.leftElbow?.diff).toBeCloseTo(90, 0);
    expect(result.jointDeltas?.rightElbow?.diff).toBeCloseTo(0, 1);
  });

  it('gives shoulders, hips and knees more weight than elbows', () => {
    expect(JOINT_WEIGHTS.leftShoulder).toBeGreaterThan(JOINT_WEIGHTS.leftElbow);
    expect(JOINT_WEIGHTS.leftHip).toBeGreaterThan(JOINT_WEIGHTS.leftElbow);
    expect(JOINT_WEIGHTS.leftKnee).toBeGreaterThan(JOINT_WEIGHTS.leftElbow);
  });

  it('returns null when no reliable landmarks are present', () => {
    const standing = createStandingPose();
    const invisible = standing.map((p) => ({ ...p, visibility: 0 }));

    const result = comparePoses(invisible, standing);

    expect(result.score).toBeNull();
    expect(result.isMatched).toBe(false);
    expect(result.reliableLandmarkCount).toBe(0);
    expect(result.differingRegion).toBeNull();
  });

  it('returns null when fewer than the minimum reliable landmarks are present', () => {
    const standing = createStandingPose();
    const sparse = standing.map((p) => ({ ...p, visibility: 0 }));
    for (const index of [
      POSE_LANDMARKS.NOSE,
      POSE_LANDMARKS.LEFT_SHOULDER,
      POSE_LANDMARKS.LEFT_ELBOW,
      POSE_LANDMARKS.RIGHT_SHOULDER,
      POSE_LANDMARKS.RIGHT_ELBOW,
    ]) {
      sparse[index].visibility = 1;
    }

    const result = comparePoses(sparse, standing);

    expect(result.score).toBeNull();
    expect(result.reliableLandmarkCount).toBe(5);
    expect(result.reliableLandmarkCount).toBeLessThan(MIN_RELIABLE_LANDMARKS);
  });

  it('returns null for empty or truncated landmark arrays without throwing', () => {
    expect(comparePoses([], []).score).toBeNull();
    expect(comparePoses(null as unknown as NormalizedLandmark[], []).score).toBeNull();
    expect(
      comparePoses(
        undefined as unknown as NormalizedLandmark[],
        createStandingPose(),
      ).score,
    ).toBeNull();

    const truncated = createStandingPose().slice(0, 10);
    const result = comparePoses(truncated, createStandingPose());
    expect(result.score).toBeNull();
    expect(result.comparableJointCount).toBe(0);
  });

  it('ignores low-confidence landmarks instead of producing NaN', () => {
    const standing = createStandingPose();
    const lowConfidence = createStandingPose();
    lowConfidence[POSE_LANDMARKS.LEFT_WRIST].visibility = MIN_LANDMARK_CONFIDENCE - 0.2;

    const result = comparePoses(standing, lowConfidence);

    expect(result.score).toBe(100);
    expect(result.reliableLandmarkCount).toBe(32);
    expect(result.comparableJointCount).toBe(8);
    expect(result.jointDeltas?.leftElbow).toBeUndefined();
    expect(result.jointDeltas?.leftShoulder).toBeDefined();
    expect(Number.isFinite(result.score)).toBe(true);
  });

  it('ignores missing landmarks safely', () => {
    const standing = createStandingPose();
    const withMissing = createStandingPose();
    (withMissing as Array<NormalizedLandmark | undefined>)[POSE_LANDMARKS.LEFT_WRIST] = undefined;

    const result = comparePoses(withMissing, standing);

    expect(result.score).toBe(100);
    expect(result.jointDeltas?.leftElbow).toBeUndefined();
    expect(result.jointDeltas?.rightElbow).toBeDefined();
  });

  it('does not change the score for small jitter within the deadband', () => {
    const standing = createStandingPose();
    const jittered = createStandingPose();
    // 4° at the elbow: horizontal offset = 0.1 * tan(4°) for a 0.1-long forearm
    const delta = 0.1 * Math.tan((4 * Math.PI) / 180);
    jittered[POSE_LANDMARKS.LEFT_WRIST].x = 0.4 + delta;
    jittered[POSE_LANDMARKS.RIGHT_WRIST].x = 0.6 - delta;

    const result = comparePoses(jittered, standing);

    expect(result.maxAngleDiff).toBeGreaterThan(0);
    expect(result.maxAngleDiff).toBeLessThan(ANGLE_DEADBAND_DEG);
    expect(result.score).toBe(100);
    expect(result.isMatched).toBe(true);
  });

  it('lowers the score when jitter exceeds the deadband', () => {
    const standing = createStandingPose();
    const shifted = createStandingPose();
    shifted[POSE_LANDMARKS.LEFT_WRIST].x = 0.4 + 0.012; // ~6.8° at the elbow
    shifted[POSE_LANDMARKS.RIGHT_WRIST].x = 0.6 - 0.012;

    const result = comparePoses(shifted, standing);

    expect(result.score).not.toBeNull();
    expect(result.score!).toBeLessThan(100);
    expect(result.score!).toBeGreaterThan(90);
  });

  it('uses aspect ratios when comparing poses from differently shaped images', () => {
    const portrait = createPhysicalPose(3 / 4);
    const landscape = createPhysicalPose(16 / 9);

    const corrected = comparePoses(landscape, portrait, {
      liveAspectRatio: 16 / 9,
      referenceAspectRatio: 3 / 4,
    });
    expect(corrected.score).toBe(100);
    expect(corrected.isMatched).toBe(true);

    const uncorrected = comparePoses(landscape, portrait);
    expect(uncorrected.score).not.toBeNull();
    expect(uncorrected.score!).toBeLessThan(100);
    expect(uncorrected.maxAngleDiff).toBeGreaterThan(ANGLE_THRESHOLD);
  });

  it('gives the same score when preview coordinates are mirrored horizontally', () => {
    const pose = withLeftArmRaised();
    const previewMirrored = flipX(pose);

    const result = comparePoses(pose, previewMirrored);

    expect(result.score).toBe(100);
    expect(result.isMatched).toBe(true);
    expect(result.jointDeltas?.leftShoulder?.diff).toBeCloseTo(0, 1);
  });

  it('treats an anatomically mirrored pose as the opposite-side pose', () => {
    // mirrorLandmarks reflects x AND swaps left/right labels, like a mirror selfie.
    const pose = withLeftArmRaised();
    const result = comparePoses(pose, mirrorLandmarks(pose));

    // Left arm raised vs right arm raised is not the same anatomical pose.
    expect(result.score).not.toBeNull();
    expect(result.score!).toBeLessThan(85);
    expect(result.isMatched).toBe(false);
    expect(result.jointDeltas?.leftShoulder?.diff).toBeCloseTo(180, 1);
    expect(result.jointDeltas?.rightShoulder?.diff).toBeCloseTo(180, 1);
  });
});

// --- mirrorLandmarks ------------------------------------------------------

describe('mirrorLandmarks', () => {
  it('reflects x and swaps left/right landmarks', () => {
    const pose = withLeftArmRaised();
    const mirrored = mirrorLandmarks(pose);

    expect(mirrored).toHaveLength(pose.length);
    expect(mirrored[POSE_LANDMARKS.LEFT_SHOULDER].x).toBeCloseTo(
      1 - pose[POSE_LANDMARKS.RIGHT_SHOULDER].x,
      5,
    );
    expect(mirrored[POSE_LANDMARKS.LEFT_SHOULDER].y).toBeCloseTo(
      pose[POSE_LANDMARKS.RIGHT_SHOULDER].y,
      5,
    );
    // left arm was raised, so after mirroring the right arm is raised
    expect(mirrored[POSE_LANDMARKS.RIGHT_ELBOW].y).toBeCloseTo(0.3, 5);
    expect(mirrored[POSE_LANDMARKS.LEFT_ELBOW].y).toBeCloseTo(0.5, 5);
  });

  it('keeps centre-line landmarks on the same side of the reflection', () => {
    const pose = createStandingPose();
    const mirrored = mirrorLandmarks(pose);
    expect(mirrored[POSE_LANDMARKS.NOSE].x).toBeCloseTo(1 - pose[POSE_LANDMARKS.NOSE].x, 5);
  });
});

// --- generateFeedback -----------------------------------------------------

describe('generateFeedback', () => {
  it('returns praise for an identical pose', () => {
    const pose = createStandingPose();
    const feedback = generateFeedback(pose, pose);

    expect(feedback.message).toContain('Great');
    expect(feedback.isMatched).toBe(true);
    expect(feedback.confidence).toBeGreaterThan(0.8);
  });

  it('tells the user to raise their left arm when the reference arm is raised', () => {
    const feedback = generateFeedback(createStandingPose(), withLeftArmRaised());

    expect(feedback.message).toMatch(/raise your left arm/i);
    expect(feedback.isMatched).toBe(false);
  });

  it('tells the user to lower their left arm when their arm is higher than the reference', () => {
    const feedback = generateFeedback(withLeftArmRaised(), createStandingPose());

    expect(feedback.message).toMatch(/lower your left arm/i);
    expect(feedback.isMatched).toBe(false);
  });

  it('tells the user to bend their right elbow more when it is too straight', () => {
    const feedback = generateFeedback(createStandingPose(), withRightElbowBent90());

    expect(feedback.message).toMatch(/bend your right elbow more/i);
    expect(feedback.isMatched).toBe(false);
  });

  it('tells the user to straighten a bent left elbow', () => {
    const feedback = generateFeedback(withLeftElbowBent90(), createStandingPose());

    expect(feedback.message).toMatch(/straighten your left elbow/i);
  });

  it('tells the user to straighten a bent left knee', () => {
    const feedback = generateFeedback(withLeftKneeBent90(), createStandingPose());

    expect(feedback.message).toMatch(/straighten your left knee/i);
  });

  it('tells the user to bend a too-straight knee when the reference knee is bent', () => {
    const feedback = generateFeedback(createStandingPose(), withLeftKneeBent90());

    expect(feedback.message).toMatch(/bend your left knee more/i);
  });

  it('tells the user to raise their left leg when the reference hip is flexed', () => {
    const feedback = generateFeedback(createStandingPose(), withLeftLegRaised());

    expect(feedback.message).toMatch(/raise your left leg/i);
  });

  it('tells the user to straighten their torso and adjust hip position when leaning', () => {
    const feedback = generateFeedback(withTorsoLean30(), createStandingPose());

    expect(feedback.message).toMatch(/straighten your torso/i);
    expect(feedback.message).toMatch(/hip/i);
  });

  it('uses a "Getting closer" tip for moderate mismatches', () => {
    const feedback = generateFeedback(withLeftElbowBent120(), createStandingPose());

    expect(feedback.message).toMatch(/getting closer/i);
    expect(feedback.message).toMatch(/straighten your left elbow/i);
    expect(feedback.isMatched).toBe(false);
  });

  it('returns a no-score message when the pose is unreliable', () => {
    const standing = createStandingPose();
    const invisible = standing.map(() => lm(0.5, 0.5, 0));

    const feedback = generateFeedback(invisible, standing);

    expect(feedback.message).toContain('Not enough');
    expect(feedback.confidence).toBeLessThan(0.6);
    expect(feedback.isMatched).toBe(false);
  });

  it('returns matched feedback for a horizontally mirrored preview pose', () => {
    const pose = withLeftArmRaised();
    const feedback = generateFeedback(pose, flipX(pose));

    expect(feedback.isMatched).toBe(true);
    expect(feedback.message).toContain('Great');
  });

  it('keeps anatomical left/right in feedback for an anatomically mirrored pose', () => {
    const pose = withLeftArmRaised();
    const feedback = generateFeedback(pose, mirrorLandmarks(pose));

    expect(feedback.isMatched).toBe(false);
    expect(feedback.message).toMatch(/left arm|right arm/i);
  });
});
