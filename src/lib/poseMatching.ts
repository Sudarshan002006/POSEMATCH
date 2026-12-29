/**
 * Pose matching library: compare live pose detection landmarks with a reference pose.
 *
 * Features:
 *   - Joint-angle comparison for shoulders, elbows, hips and knees + torso lean
 *   - A small angle deadband so detection jitter does not make the score flicker
 *   - Aspect-ratio-aware angles (MediaPipe x/y are normalized to image width/height)
 *   - Mirror helper that swaps anatomical left/right and reflects x
 *   - Specific, directional feedback for the joint that differs the most
 *
 * All processing is local, no network calls.
 */

import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { POSE_LANDMARKS } from '../hooks/usePoseDetection';

// Minimum confidence for a landmark to be considered reliable
export const MIN_LANDMARK_CONFIDENCE = 0.3;

// Minimum number of reliable landmarks needed for a meaningful comparison
export const MIN_RELIABLE_LANDMARKS = 8;

// Minimum number of comparable joint angles needed to produce a score
export const MIN_COMPARABLE_JOINTS = 2;

// Degrees of difference that count as a real mismatch (used for "matched" and feedback)
export const ANGLE_THRESHOLD = 15;

// Differences below this are treated as detection jitter (contribute 0 error)
export const ANGLE_DEADBAND_DEG = 5;

// Effective angular difference at which a joint contributes zero similarity
export const ANGLE_FULL_ERROR_DEG = 60;

// Score needed (together with maxAngleDiff <= ANGLE_THRESHOLD) to be "matched"
export const MATCH_SCORE = 85;

/**
 * Joint weights. Core joints (shoulders, hips, knees) are weighted a bit higher
 * than elbows and the torso-lean reference line.
 */
export const JOINT_WEIGHTS = {
  torsoLean: 1.0,
  leftShoulder: 1.5,
  rightShoulder: 1.5,
  leftElbow: 1.0,
  rightElbow: 1.0,
  leftHip: 1.5,
  rightHip: 1.5,
  leftKnee: 1.5,
  rightKnee: 1.5,
} as const;

/** Blend of the weighted mean similarity and the worst joint's similarity. */
export const SCORE_WEIGHTS = { mean: 0.75, worst: 0.25 } as const;

export type BodyRegion = 'torso' | 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg';

export type JointName =
  | 'torsoLean'
  | 'leftShoulder'
  | 'rightShoulder'
  | 'leftElbow'
  | 'rightElbow'
  | 'leftHip'
  | 'rightHip'
  | 'leftKnee'
  | 'rightKnee';

export const JOINT_NAMES: readonly JointName[] = [
  'torsoLean',
  'leftShoulder',
  'rightShoulder',
  'leftElbow',
  'rightElbow',
  'leftHip',
  'rightHip',
  'leftKnee',
  'rightKnee',
];

const JOINT_REGIONS: Record<JointName, BodyRegion> = {
  torsoLean: 'torso',
  leftShoulder: 'leftArm',
  rightShoulder: 'rightArm',
  leftElbow: 'leftArm',
  rightElbow: 'rightArm',
  leftHip: 'leftLeg',
  rightHip: 'rightLeg',
  leftKnee: 'leftLeg',
  rightKnee: 'rightLeg',
};

interface TripletJoint {
  readonly name: Exclude<JointName, 'torsoLean'>;
  /** [end A, vertex, end B] — the angle is measured at the vertex. */
  readonly points: readonly [number, number, number];
}

const TRIPLET_JOINTS: readonly TripletJoint[] = [
  {
    name: 'leftElbow',
    points: [POSE_LANDMARKS.LEFT_SHOULDER, POSE_LANDMARKS.LEFT_ELBOW, POSE_LANDMARKS.LEFT_WRIST],
  },
  {
    name: 'rightElbow',
    points: [POSE_LANDMARKS.RIGHT_SHOULDER, POSE_LANDMARKS.RIGHT_ELBOW, POSE_LANDMARKS.RIGHT_WRIST],
  },
  {
    name: 'leftShoulder',
    points: [POSE_LANDMARKS.LEFT_ELBOW, POSE_LANDMARKS.LEFT_SHOULDER, POSE_LANDMARKS.LEFT_HIP],
  },
  {
    name: 'rightShoulder',
    points: [POSE_LANDMARKS.RIGHT_ELBOW, POSE_LANDMARKS.RIGHT_SHOULDER, POSE_LANDMARKS.RIGHT_HIP],
  },
  {
    name: 'leftHip',
    points: [POSE_LANDMARKS.LEFT_SHOULDER, POSE_LANDMARKS.LEFT_HIP, POSE_LANDMARKS.LEFT_KNEE],
  },
  {
    name: 'rightHip',
    points: [POSE_LANDMARKS.RIGHT_SHOULDER, POSE_LANDMARKS.RIGHT_HIP, POSE_LANDMARKS.RIGHT_KNEE],
  },
  {
    name: 'leftKnee',
    points: [POSE_LANDMARKS.LEFT_HIP, POSE_LANDMARKS.LEFT_KNEE, POSE_LANDMARKS.LEFT_ANKLE],
  },
  {
    name: 'rightKnee',
    points: [POSE_LANDMARKS.RIGHT_HIP, POSE_LANDMARKS.RIGHT_KNEE, POSE_LANDMARKS.RIGHT_ANKLE],
  },
];

/** Left/right landmark pairs that swap when an image is mirrored. */
const MIRROR_SWAP: Readonly<Record<number, number>> = {
  [POSE_LANDMARKS.LEFT_EYE_INNER]: POSE_LANDMARKS.RIGHT_EYE_INNER,
  [POSE_LANDMARKS.RIGHT_EYE_INNER]: POSE_LANDMARKS.LEFT_EYE_INNER,
  [POSE_LANDMARKS.LEFT_EYE]: POSE_LANDMARKS.RIGHT_EYE,
  [POSE_LANDMARKS.RIGHT_EYE]: POSE_LANDMARKS.LEFT_EYE,
  [POSE_LANDMARKS.LEFT_EYE_OUTER]: POSE_LANDMARKS.RIGHT_EYE_OUTER,
  [POSE_LANDMARKS.RIGHT_EYE_OUTER]: POSE_LANDMARKS.LEFT_EYE_OUTER,
  [POSE_LANDMARKS.LEFT_EAR]: POSE_LANDMARKS.RIGHT_EAR,
  [POSE_LANDMARKS.RIGHT_EAR]: POSE_LANDMARKS.LEFT_EAR,
  [POSE_LANDMARKS.MOUTH_LEFT]: POSE_LANDMARKS.MOUTH_RIGHT,
  [POSE_LANDMARKS.MOUTH_RIGHT]: POSE_LANDMARKS.MOUTH_LEFT,
  [POSE_LANDMARKS.LEFT_SHOULDER]: POSE_LANDMARKS.RIGHT_SHOULDER,
  [POSE_LANDMARKS.RIGHT_SHOULDER]: POSE_LANDMARKS.LEFT_SHOULDER,
  [POSE_LANDMARKS.LEFT_ELBOW]: POSE_LANDMARKS.RIGHT_ELBOW,
  [POSE_LANDMARKS.RIGHT_ELBOW]: POSE_LANDMARKS.LEFT_ELBOW,
  [POSE_LANDMARKS.LEFT_WRIST]: POSE_LANDMARKS.RIGHT_WRIST,
  [POSE_LANDMARKS.RIGHT_WRIST]: POSE_LANDMARKS.LEFT_WRIST,
  [POSE_LANDMARKS.LEFT_PINKY]: POSE_LANDMARKS.RIGHT_PINKY,
  [POSE_LANDMARKS.RIGHT_PINKY]: POSE_LANDMARKS.LEFT_PINKY,
  [POSE_LANDMARKS.LEFT_INDEX]: POSE_LANDMARKS.RIGHT_INDEX,
  [POSE_LANDMARKS.RIGHT_INDEX]: POSE_LANDMARKS.LEFT_INDEX,
  [POSE_LANDMARKS.LEFT_THUMB]: POSE_LANDMARKS.RIGHT_THUMB,
  [POSE_LANDMARKS.RIGHT_THUMB]: POSE_LANDMARKS.LEFT_THUMB,
  [POSE_LANDMARKS.LEFT_HIP]: POSE_LANDMARKS.RIGHT_HIP,
  [POSE_LANDMARKS.RIGHT_HIP]: POSE_LANDMARKS.LEFT_HIP,
  [POSE_LANDMARKS.LEFT_KNEE]: POSE_LANDMARKS.RIGHT_KNEE,
  [POSE_LANDMARKS.RIGHT_KNEE]: POSE_LANDMARKS.LEFT_KNEE,
  [POSE_LANDMARKS.LEFT_ANKLE]: POSE_LANDMARKS.RIGHT_ANKLE,
  [POSE_LANDMARKS.RIGHT_ANKLE]: POSE_LANDMARKS.LEFT_ANKLE,
  [POSE_LANDMARKS.LEFT_HEEL]: POSE_LANDMARKS.RIGHT_HEEL,
  [POSE_LANDMARKS.RIGHT_HEEL]: POSE_LANDMARKS.LEFT_HEEL,
  [POSE_LANDMARKS.LEFT_FOOT_INDEX]: POSE_LANDMARKS.RIGHT_FOOT_INDEX,
  [POSE_LANDMARKS.RIGHT_FOOT_INDEX]: POSE_LANDMARKS.LEFT_FOOT_INDEX,
};

export interface NormalizedPose {
  /** Normalized landmarks with origin at hip center */
  landmarks: NormalizedLandmark[];
  /** Scale factor used for normalization */
  scale: number;
  /** Whether we used the model's normalized coords directly (scale=1) */
  isNormalized: boolean;
}

export interface JointAngles {
  torsoLean: number | null;
  leftShoulder: number | null;
  rightShoulder: number | null;
  leftElbow: number | null;
  rightElbow: number | null;
  leftHip: number | null;
  rightHip: number | null;
  leftKnee: number | null;
  rightKnee: number | null;
}

export interface JointDelta {
  /** Live joint angle in degrees */
  live: number;
  /** Reference joint angle in degrees */
  reference: number;
  /** live - reference in degrees; the sign shows which way to move */
  delta: number;
  /** Absolute difference in degrees */
  diff: number;
  /** Difference after the jitter deadband, in degrees */
  effectiveDiff: number;
  /** Per-joint similarity in [0, 1] */
  similarity: number;
}

export type JointDeltas = Partial<Record<JointName, JointDelta>>;

export interface PoseComparison {
  /** Similarity score from 0 to 100, or null if the data is unreliable */
  score: number | null;
  /** Body region with the largest angular difference */
  differingRegion: BodyRegion | null;
  /** Maximum raw angular difference in degrees among comparable joints */
  maxAngleDiff: number;
  /** Number of landmarks reliable in both live and reference poses */
  reliableLandmarkCount: number;
  /** Number of joint angles comparable in both poses */
  comparableJointCount: number;
  /** Whether the pose counts as matched (score and worst joint within tolerance) */
  isMatched: boolean;
  /** Per-joint angle details (only joints reliable in both poses) */
  jointDeltas?: JointDeltas;
}

export interface CompareOptions {
  /** width / height of the image the live landmarks came from (default 1) */
  liveAspectRatio?: number;
  /** width / height of the reference image (default 1) */
  referenceAspectRatio?: number;
}

export interface FeedbackResult {
  /** Human-readable feedback message */
  message: string;
  /** Confidence in the feedback (0-1) */
  confidence: number;
  /** Whether the pose is considered "matched" */
  isMatched: boolean;
}

/** Sanitize an optional aspect ratio; fall back to 1 for missing/invalid values. */
function sanitizeAspect(aspectRatio: number | undefined): number {
  return aspectRatio !== undefined && Number.isFinite(aspectRatio) && aspectRatio > 0
    ? aspectRatio
    : 1;
}

/**
 * Check if a landmark is usable: present, finite coordinates and enough visibility.
 */
function isLandmarkReliable(landmark: NormalizedLandmark | undefined): landmark is NormalizedLandmark {
  if (!landmark) return false;
  if (!Number.isFinite(landmark.x) || !Number.isFinite(landmark.y)) return false;
  return (landmark.visibility ?? 0) >= MIN_LANDMARK_CONFIDENCE;
}

/**
 * Angle between two vectors in degrees, or null for degenerate (zero-length) vectors.
 */
function angleBetween(
  ux: number,
  uy: number,
  vx: number,
  vy: number,
): number | null {
  const magU = Math.hypot(ux, uy);
  const magV = Math.hypot(vx, vy);
  if (magU === 0 || magV === 0) return null;
  const cos = Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (magU * magV)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Angle at `vertex` between the rays to `a` and `b`, in degrees [0, 180].
 * `aspectRatio` (width / height) converts normalized x/y into comparable units.
 */
export function calculateJointAngle(
  a: NormalizedLandmark,
  vertex: NormalizedLandmark,
  b: NormalizedLandmark,
  aspectRatio = 1,
): number | null {
  const aspect = sanitizeAspect(aspectRatio);
  return angleBetween(
    (a.x - vertex.x) * aspect,
    a.y - vertex.y,
    (b.x - vertex.x) * aspect,
    b.y - vertex.y,
  );
}

/**
 * Calculate available joint angles from landmarks.
 *
 * Each joint is computed independently: a low-confidence or missing landmark only
 * disables the joints that use it (the result is null for those joints), it does not
 * discard the rest of the pose.
 */
export function calculateJointAngles(
  landmarks: NormalizedLandmark[],
  aspectRatio = 1,
): JointAngles {
  const aspect = sanitizeAspect(aspectRatio);
  const angles: JointAngles = {
    torsoLean: null,
    leftShoulder: null,
    rightShoulder: null,
    leftElbow: null,
    rightElbow: null,
    leftHip: null,
    rightHip: null,
    leftKnee: null,
    rightKnee: null,
  };

  if (!Array.isArray(landmarks)) return angles;

  for (const joint of TRIPLET_JOINTS) {
    const [aIndex, vertexIndex, bIndex] = joint.points;
    const a = landmarks[aIndex];
    const vertex = landmarks[vertexIndex];
    const b = landmarks[bIndex];
    if (isLandmarkReliable(a) && isLandmarkReliable(vertex) && isLandmarkReliable(b)) {
      angles[joint.name] = calculateJointAngle(a, vertex, b, aspect);
    }
  }

  // Torso lean: angle between the hip-midpoint -> shoulder-midpoint line and "up".
  const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
  const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
  const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
  const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
  if (
    isLandmarkReliable(leftHip) &&
    isLandmarkReliable(rightHip) &&
    isLandmarkReliable(leftShoulder) &&
    isLandmarkReliable(rightShoulder)
  ) {
    const hipMidX = (leftHip.x + rightHip.x) / 2;
    const hipMidY = (leftHip.y + rightHip.y) / 2;
    const shoulderMidX = (leftShoulder.x + rightShoulder.x) / 2;
    const shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2;
    // "Up" in image coordinates is (0, -1).
    angles.torsoLean = angleBetween(
      (shoulderMidX - hipMidX) * aspect,
      shoulderMidY - hipMidY,
      0,
      -1,
    );
  }

  return angles;
}

/**
 * Calculate the midpoint between left and right hips - used as body origin.
 */
function hipMidpoint(landmarks: NormalizedLandmark[]): NormalizedLandmark {
  const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
  const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
  if (!leftHip || !rightHip) return { x: 0, y: 0, z: 0, visibility: 0 };
  return {
    x: (leftHip.x + rightHip.x) / 2,
    y: (leftHip.y + rightHip.y) / 2,
    z: (leftHip.z + rightHip.z) / 2,
    visibility: Math.min(leftHip.visibility ?? 1, rightHip.visibility ?? 1),
  };
}

/**
 * Calculate body scale based on shoulder-to-hip distance.
 */
function bodyScale(landmarks: NormalizedLandmark[]): number {
  const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
  const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
  const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
  const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];

  const shoulderWidth = leftShoulder && rightShoulder
    ? Math.hypot(leftShoulder.x - rightShoulder.x, leftShoulder.y - rightShoulder.y)
    : 0;

  const hipWidth = leftHip && rightHip
    ? Math.hypot(leftHip.x - rightHip.x, leftHip.y - rightHip.y)
    : 0;

  const scale = (shoulderWidth + hipWidth) / 2;
  return scale > 0 ? scale : 1;
}

/**
 * Normalize pose landmarks to a hip-centered, scale-invariant coordinate system.
 */
export function normalizeLandmarks(landmarks: NormalizedLandmark[]): NormalizedPose {
  const origin = hipMidpoint(landmarks);
  const scale = bodyScale(landmarks);

  const normalized = landmarks.map((lm) => ({
    x: ((lm.x - origin.x) / scale) * 0.5,
    y: ((lm.y - origin.y) / scale) * 0.5,
    z: lm.z,
    visibility: lm.visibility ?? 0,
  }));

  return {
    landmarks: normalized,
    scale,
    isNormalized: true,
  };
}

/**
 * Mirror landmarks the way a mirrored (selfie) image would be detected:
 * reflect x around 0.5 and swap anatomical left/right landmarks.
 * Joint angles are preserved by this transform, so a mirrored pose scores the same.
 */
export function mirrorLandmarks(landmarks: NormalizedLandmark[]): NormalizedLandmark[] {
  const mirrored: NormalizedLandmark[] = new Array(landmarks.length);
  for (let i = 0; i < landmarks.length; i++) {
    const source = landmarks[MIRROR_SWAP[i] ?? i];
    if (source) mirrored[i] = { ...source, x: 1 - source.x };
  }
  return mirrored;
}

/**
 * Compare live and reference poses using joint angles.
 *
 * Reliability rules:
 *   - Landmarks below MIN_LANDMARK_CONFIDENCE (or missing/non-finite) are ignored.
 *   - Fewer than MIN_RELIABLE_LANDMARKS reliable landmarks in both poses → score null.
 *   - Fewer than MIN_COMPARABLE_JOINTS comparable joint angles → score null.
 */
export function comparePoses(
  liveLandmarks: NormalizedLandmark[],
  referenceLandmarks: NormalizedLandmark[],
  options: CompareOptions = {},
): PoseComparison {
  const empty: PoseComparison = {
    score: null,
    differingRegion: null,
    maxAngleDiff: 0,
    reliableLandmarkCount: 0,
    comparableJointCount: 0,
    isMatched: false,
  };

  if (!Array.isArray(liveLandmarks) || !Array.isArray(referenceLandmarks)) {
    return empty;
  }

  let reliableLandmarkCount = 0;
  for (let i = 0; i < 33; i++) {
    if (isLandmarkReliable(liveLandmarks[i]) && isLandmarkReliable(referenceLandmarks[i])) {
      reliableLandmarkCount++;
    }
  }
  if (reliableLandmarkCount < MIN_RELIABLE_LANDMARKS) {
    return { ...empty, reliableLandmarkCount };
  }

  const liveAngles = calculateJointAngles(liveLandmarks, options.liveAspectRatio);
  const refAngles = calculateJointAngles(referenceLandmarks, options.referenceAspectRatio);

  const jointDeltas: JointDeltas = {};
  let weightSum = 0;
  let weightedSimilaritySum = 0;
  let worstSimilarity: number | null = null;
  let maxAngleDiff = 0;
  let topJoint: JointName | null = null;
  let topEffectiveDiff = -1;
  let comparableJointCount = 0;

  for (const name of JOINT_NAMES) {
    const live = liveAngles[name];
    const reference = refAngles[name];
    if (live === null || reference === null) continue;

    const delta = live - reference;
    const diff = Math.abs(delta);
    const effectiveDiff = Math.max(0, diff - ANGLE_DEADBAND_DEG);
    const similarity = Math.max(0, 1 - effectiveDiff / ANGLE_FULL_ERROR_DEG);
    const weight = JOINT_WEIGHTS[name];

    weightedSimilaritySum += similarity * weight;
    weightSum += weight;
    if (worstSimilarity === null || similarity < worstSimilarity) {
      worstSimilarity = similarity;
    }
    if (effectiveDiff > topEffectiveDiff) {
      topEffectiveDiff = effectiveDiff;
      topJoint = name;
    }
    if (diff > maxAngleDiff) maxAngleDiff = diff;

    jointDeltas[name] = { live, reference, delta, diff, effectiveDiff, similarity };
    comparableJointCount++;
  }

  if (comparableJointCount < MIN_COMPARABLE_JOINTS || weightSum <= 0 || worstSimilarity === null) {
    return { ...empty, reliableLandmarkCount, comparableJointCount };
  }

  const meanSimilarity = weightedSimilaritySum / weightSum;
  const combined =
    SCORE_WEIGHTS.mean * meanSimilarity + SCORE_WEIGHTS.worst * worstSimilarity;
  const score = Math.max(0, Math.min(100, Math.round(combined * 100)));

  return {
    score,
    differingRegion: topJoint ? JOINT_REGIONS[topJoint] : null,
    maxAngleDiff,
    reliableLandmarkCount,
    comparableJointCount,
    isMatched: score >= MATCH_SCORE && maxAngleDiff <= ANGLE_THRESHOLD,
    jointDeltas,
  };
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * Turn a signed angle delta into a short, directional instruction.
 * Angle conventions: elbows/knees/hips are ~180° when straight, shoulders are
 * ~0° with the arm down and ~180° with the arm overhead.
 */
function describeJointDelta(name: JointName, delta: number): string {
  const side = name.startsWith('left') ? 'left' : 'right';
  switch (name) {
    case 'leftShoulder':
    case 'rightShoulder':
      return delta < 0 ? `Raise your ${side} arm` : `Lower your ${side} arm`;
    case 'leftElbow':
    case 'rightElbow':
      return delta > 0
        ? `Bend your ${side} elbow more`
        : `Straighten your ${side} elbow`;
    case 'leftHip':
    case 'rightHip':
      return delta > 0
        ? `Raise your ${side} leg from the hip`
        : `Lower your ${side} leg from the hip`;
    case 'leftKnee':
    case 'rightKnee':
      return delta > 0
        ? `Bend your ${side} knee more`
        : `Straighten your ${side} knee`;
    case 'torsoLean':
      return delta > 0
        ? 'Straighten your torso and adjust your hip position'
        : 'Lean your torso to match the reference';
  }
}

/**
 * Generate one short, actionable tip from the joint with the largest angular
 * difference. Returns a "no reliable pose" message when the score is null.
 */
export function generateFeedback(
  liveLandmarks: NormalizedLandmark[],
  referenceLandmarks: NormalizedLandmark[],
  options: CompareOptions = {},
): FeedbackResult {
  const comparison = comparePoses(liveLandmarks, referenceLandmarks, options);

  if (comparison.score === null || !comparison.jointDeltas) {
    return {
      message: 'Not enough body visible for a reliable score. Step back and face the camera.',
      confidence: 0.3,
      isMatched: false,
    };
  }

  if (comparison.isMatched) {
    return {
      message: 'Great! Your pose is closely matched.',
      confidence: 0.9,
      isMatched: true,
    };
  }

  let topName: JointName | null = null;
  let topDelta: JointDelta | null = null;
  for (const name of JOINT_NAMES) {
    const delta = comparison.jointDeltas[name];
    if (!delta) continue;
    if (topDelta === null || delta.effectiveDiff > topDelta.effectiveDiff) {
      topName = name;
      topDelta = delta;
    }
  }

  // A leaning torso tilts the shoulder line, which also swings the shoulder,
  // elbow and hip angles. When the torso itself differs clearly from the
  // reference, point at the torso rather than at a limb that follows from it.
  const torsoDelta = comparison.jointDeltas.torsoLean;
  if (
    torsoDelta &&
    topName !== 'torsoLean' &&
    torsoDelta.effectiveDiff >= ANGLE_THRESHOLD
  ) {
    topName = 'torsoLean';
    topDelta = torsoDelta;
  }

  if (!topName || !topDelta || topDelta.effectiveDiff <= 0) {
    return {
      message: 'Your pose is close. Small adjustments will help.',
      confidence: 0.6,
      isMatched: false,
    };
  }

  const tip = describeJointDelta(topName, topDelta.delta);
  const gettingCloser = comparison.score >= 70;
  return {
    message: `${gettingCloser ? 'Getting closer — ' : ''}${lowerFirst(tip)}.`,
    confidence: gettingCloser ? 0.75 : 0.8,
    isMatched: false,
  };
}
