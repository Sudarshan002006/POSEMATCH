interface CountdownBadgeProps {
  /** Whole seconds left: 3, 2, 1… */
  seconds: number;
  onCancel: () => void;
}

/**
 * Floating self-timer display in the top of the stage: a big amber number and
 * a Cancel button. It is DOM only (never part of the photo). The number is
 * re-keyed every second so the fade-in animation replays like a soft tick.
 */
export function CountdownBadge({ seconds, onCancel }: CountdownBadgeProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-5 flex flex-col items-center gap-2.5">
      <div
        key={seconds}
        aria-hidden="true"
        className="grid size-20 animate-fade-in place-items-center rounded-full bg-black/60 ring-1 ring-white/15"
      >
        {/* Fixed colours: this badge always sits on a dark scrim over the video, in both themes. */}
        <span className="text-5xl leading-none font-semibold text-[#ffb84d] tabular-nums">{seconds}</span>
      </div>

      <button
        type="button"
        onClick={onCancel}
        className="pointer-events-auto h-10 rounded-full bg-black/60 px-5 text-sm font-medium text-[#f5f4f0] ring-1 ring-white/15 transition-transform duration-150 hover:bg-black/75 active:scale-95"
      >
        Cancel
      </button>

      {/* Screen readers hear the countdown without the visual number being read twice. */}
      <span className="sr-only" role="status" aria-live="assertive">
        Capturing in {seconds} {seconds === 1 ? 'second' : 'seconds'}
      </span>
    </div>
  );
}
