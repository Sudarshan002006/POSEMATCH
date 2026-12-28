/**
 * Photo shapes (aspect ratios) the user can pick on the camera screen.
 *
 * The chosen shape applies everywhere at once:
 *   - the live preview stage resizes to that shape
 *   - the reference overlay is fitted inside the new stage
 *   - the saved photo is cropped to the same shape
 */

export interface AspectRatio {
  /** Stable key, e.g. "3:4". */
  id: string;
  /** Short text on buttons, e.g. "3:4". */
  label: string;
  /** Friendly name shown in the picker. */
  name: string;
  /** Shape = width ÷ height, written as a small whole-number fraction. */
  width: number;
  height: number;
}

/** In the order shown in the picker. The first one is the default. */
export const ASPECT_RATIOS: readonly AspectRatio[] = [
  { id: '3:4', label: '3:4', name: 'Portrait', width: 3, height: 4 },
  { id: '4:3', label: '4:3', name: 'Landscape', width: 4, height: 3 },
  { id: '1:1', label: '1:1', name: 'Square', width: 1, height: 1 },
  { id: '9:16', label: '9:16', name: 'Story', width: 9, height: 16 },
  { id: '16:9', label: '16:9', name: 'Wide', width: 16, height: 9 },
];

export const DEFAULT_ASPECT: AspectRatio = ASPECT_RATIOS[0];

/** Width ÷ height as a number, e.g. 3:4 → 0.75. */
export function aspectValue(ratio: AspectRatio): number {
  return ratio.width / ratio.height;
}

/**
 * CSS width for a box of shape `width ÷ height` that is as large as possible
 * inside the parent size-container (`container-type: size`), never overflowing:
 *
 *   width  ≤ 100% of the container width
 *   height = width ÷ aspect ≤ 100% of the container height
 *   ⇒ width = min(100cqw, aspect × 100cqh)
 *
 * `cqw` / `cqh` are container query units (1% of the container's box).
 */
export function fitWidthCss(width: number, height: number): string {
  const aspect = width / height;
  // 4 decimals is plenty for CSS; String() drops trailing zeros.
  const percentOfHeight = Number((aspect * 100).toFixed(4));
  return `min(100cqw, ${percentOfHeight}cqh)`;
}
