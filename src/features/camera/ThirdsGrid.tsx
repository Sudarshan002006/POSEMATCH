/**
 * Rule-of-thirds guide: two vertical and two horizontal lines at 33.3% / 66.7%.
 *
 * It is a DOM layer on top of the camera view — never drawn into a capture —
 * and ignores pointer events so it can't get in the way of dragging the overlay.
 * The viewBox is 360×480 (the stage's 3:4 ratio), so the lines scale evenly.
 * Each line is drawn twice: a faint dark stroke underneath a thin white one,
 * which keeps it visible on both bright and dark scenes.
 */
export function ThirdsGrid() {
  const lines = 'M120 0V480M240 0V480M0 160H360M0 320H360';

  return (
    <svg
      viewBox="0 0 360 480"
      className="pointer-events-none absolute inset-0 h-full w-full"
      fill="none"
      aria-hidden="true"
    >
      <path d={lines} stroke="#000" strokeOpacity="0.35" strokeWidth="3" />
      <path d={lines} stroke="#fff" strokeOpacity="0.65" strokeWidth="1" />
    </svg>
  );
}
