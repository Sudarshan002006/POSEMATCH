import { Flashlight, Grid3x3, Timer } from 'lucide-react';
import { IconButton } from '../../components/ui/IconButton';
import { cn } from '../../lib/cn';

interface CaptureBarProps {
  /** 0 = no timer, 3 or 10 = seconds to wait before capturing. */
  timerSeconds: number;
  onCycleTimer: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  /** Only true when the open camera reports torch support. */
  torchSupported: boolean;
  torchOn: boolean;
  onToggleTorch: () => void;
  /** True while the camera is starting or a photo is being prepared — the shutter is blocked. */
  busy: boolean;
  /** While true, the shutter turns amber and cancels the countdown instead of starting a new one. */
  isCountingDown: boolean;
  onShutter: () => void;
}

/**
 * The bottom action row, always visible on the camera screen:
 *
 *   [ Timer / 3s / 10s ]      (  shutter  )      [ torch?  grid ]
 *
 * Tapping the timer chip cycles Off → 3s → 10s → Off. The torch button
 * only appears when the active camera supports a flashlight.
 */
export function CaptureBar({
  timerSeconds,
  onCycleTimer,
  showGrid,
  onToggleGrid,
  torchSupported,
  torchOn,
  onToggleTorch,
  busy,
  isCountingDown,
  onShutter,
}: CaptureBarProps) {
  const timerOn = timerSeconds > 0;

  const timerLabel = isCountingDown
    ? `Self-timer running (${timerSeconds} seconds)`
    : timerOn
      ? `Self-timer ${timerSeconds} seconds. Tap to change.`
      : 'Self-timer off. Tap to set 3 seconds.';

  const shutterLabel = isCountingDown
    ? 'Cancel the timer'
    : timerSeconds > 0
      ? `Take photo after a ${timerSeconds} second timer`
      : 'Take photo';

  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
      <div className="flex justify-start">
        <button
          type="button"
          onClick={onCycleTimer}
          disabled={busy || isCountingDown}
          aria-label={timerLabel}
          title="Self-timer"
          className={cn(
            'inline-flex h-12 items-center gap-1.5 rounded-full border px-4 text-sm font-medium',
            'transition-[transform,background-color,color,opacity] duration-150 active:scale-95',
            'disabled:pointer-events-none disabled:opacity-40',
            timerOn
              ? 'border-accent/40 bg-accent-soft text-accent'
              : 'border-line bg-raised text-muted hover:bg-raised-hover',
          )}
        >
          <Timer className="size-4" aria-hidden="true" />
          {timerOn ? `${timerSeconds}s` : 'Timer'}
        </button>
      </div>

      {/* Shutter: a white ring with a filled circle inside — the classic camera look. */}
      <button
        type="button"
        onClick={onShutter}
        disabled={busy && !isCountingDown}
        aria-label={shutterLabel}
        className="group relative grid size-[72px] shrink-0 place-items-center rounded-full disabled:pointer-events-none disabled:opacity-40"
      >
        <span
          aria-hidden="true"
          className={cn(
            'absolute inset-0 rounded-full border-[3px] transition-[transform,border-color] duration-150 group-active:scale-95',
            isCountingDown ? 'border-accent/70' : 'border-text/90',
          )}
        />
        <span
          aria-hidden="true"
          className={cn(
            'size-14 rounded-full transition-[transform,background-color] duration-150 group-active:scale-90',
            isCountingDown ? 'bg-accent' : 'bg-text',
          )}
        />
      </button>

      <div className="flex justify-end gap-2">
        {torchSupported && (
          <IconButton
            label={torchOn ? 'Turn flashlight off' : 'Turn flashlight on'}
            active={torchOn}
            aria-pressed={torchOn}
            onClick={onToggleTorch}
            disabled={isCountingDown}
          >
            <Flashlight className="size-5" aria-hidden="true" />
          </IconButton>
        )}
        <IconButton
          label={showGrid ? 'Hide rule-of-thirds grid' : 'Show rule-of-thirds grid'}
          active={showGrid}
          aria-pressed={showGrid}
          onClick={onToggleGrid}
          disabled={isCountingDown}
        >
          <Grid3x3 className="size-5" aria-hidden="true" />
        </IconButton>
      </div>
    </div>
  );
}
