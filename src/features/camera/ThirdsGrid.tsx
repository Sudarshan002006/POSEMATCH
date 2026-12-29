/**
 * Rule-of-thirds guide: two vertical and two horizontal lines at 33.3% / 66.7%.
 *
 * It is a DOM layer on top of the camera view - never drawn into a capture -
 * and ignores pointer events so it can't get in the way of dragging the overlay.
 * The viewBox is a normalized 3x3 square stretched across the stage, so the
 * lines always sit at exact thirds of the current preview shape (3:4, 4:3,
 * 1:1, 9:16, 16:9...). `vector-effect` keeps the stroke width visually
 * consistent even when the two axes scale by different amounts.
 * Each line is drawn twice: a faint dark stroke underneath a thin white one,
 * which keeps it visible on both bright and dark scenes.
 */
export function ThirdsGrid() {
  const lines = 'M1 0V3M2 0V3M0 1H3M0 2H3';

  return (
    <svg
      viewBox="0 0 3 3"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full"
      fill="none"
      aria-hidden="true"
    >
      <path
        d={lines}
        stroke="#000"
        strokeOpacity="0.35"
        strokeWidth="3"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={lines}
        stroke="#fff"
        strokeOpacity="0.65"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
