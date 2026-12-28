import { Eye, EyeOff, FlipHorizontal2, Library, Minus, Plus, RotateCcw } from 'lucide-react';
import type { ChangeEvent, CSSProperties } from 'react';
import { IconButton } from '../../components/ui/IconButton';
import type { ReferenceImage } from '../../hooks/useReference';
import { cn } from '../../lib/cn';
import { MAX_OVERLAY_OPACITY, MIN_OVERLAY_OPACITY } from '../../lib/overlay';

interface OverlayPanelProps {
  reference: ReferenceImage;
  /** Opacity as a whole percentage, 10–80. */
  opacityPercent: number;
  onOpacityChange: (percent: number) => void;
  visible: boolean;
  onToggleVisible: () => void;
  flipped: boolean;
  onFlip: () => void;
  atMinScale: boolean;
  atMaxScale: boolean;
  onSmaller: () => void;
  onBigger: () => void;
  canReset: boolean;
  onReset: () => void;
  /** Fired when a new photo is chosen from the thumbnail's file picker. */
  onPickFile: (event: ChangeEvent<HTMLInputElement>) => void;
  /** Opens the saved reference library sheet, when there are saved references. */
  onOpenLibrary?: () => void;
  libraryCount?: number;
  disabled?: boolean;
}

/**
 * The control deck shown once a reference photo is loaded:
 *   row 1 — thumbnail (tap to change the photo) · library · opacity slider · value
 *   row 2 — show/hide · flip · smaller · bigger · reset
 */
export function OverlayPanel({
  reference,
  opacityPercent,
  onOpacityChange,
  visible,
  onToggleVisible,
  flipped,
  onFlip,
  atMinScale,
  atMaxScale,
  onSmaller,
  onBigger,
  canReset,
  onReset,
  onPickFile,
  onOpenLibrary,
  libraryCount = 0,
  disabled = false,
}: OverlayPanelProps) {
  const fillPercent =
    ((opacityPercent - MIN_OVERLAY_OPACITY) / (MAX_OVERLAY_OPACITY - MIN_OVERLAY_OPACITY)) * 100;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        {/* A <label> wrapping a visually-hidden file input: tapping the thumbnail
            opens the phone's photo picker natively (no JavaScript click needed). */}
        <label
          title="Change reference photo"
          className={cn(
            'relative size-12 shrink-0 cursor-pointer overflow-hidden rounded-2xl border border-line-strong bg-surface',
            'transition-transform duration-150 active:scale-95',
            'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
            disabled && 'pointer-events-none opacity-40',
          )}
        >
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Change reference photo"
            onChange={onPickFile}
            disabled={disabled}
          />
          <img
            src={reference.url}
            alt=""
            className="pointer-events-none h-full w-full object-cover"
            draggable={false}
          />
        </label>

        {onOpenLibrary && libraryCount > 0 && (
          <IconButton
            label={`Open reference library (${libraryCount} saved)`}
            onClick={onOpenLibrary}
            disabled={disabled}
          >
            <Library className="size-5" aria-hidden="true" />
          </IconButton>
        )}

        <input
          type="range"
          min={MIN_OVERLAY_OPACITY}
          max={MAX_OVERLAY_OPACITY}
          step={5}
          value={opacityPercent}
          onChange={(event) => onOpacityChange(Number(event.target.value))}
          disabled={disabled}
          aria-label="Overlay opacity"
          aria-valuetext={`${opacityPercent}%`}
          className="range-amber min-w-0 flex-1"
          style={{ '--fill': `${fillPercent}%` } as CSSProperties}
        />

        {/* The slider already announces its value to screen readers, so this is visual only. */}
        <span className="w-10 shrink-0 text-right text-sm tabular-nums text-muted" aria-hidden="true">
          {opacityPercent}%
        </span>
      </div>

      <div className="flex items-center justify-between gap-1">
        <IconButton
          label={visible ? 'Hide overlay' : 'Show overlay'}
          onClick={onToggleVisible}
          disabled={disabled}
          active={!visible}
        >
          {visible ? <Eye className="size-5" aria-hidden="true" /> : <EyeOff className="size-5" aria-hidden="true" />}
        </IconButton>

        <IconButton
          label="Flip overlay left to right"
          onClick={onFlip}
          disabled={disabled}
          active={flipped}
          aria-pressed={flipped}
        >
          <FlipHorizontal2 className="size-5" aria-hidden="true" />
        </IconButton>

        <IconButton label="Make overlay smaller" onClick={onSmaller} disabled={disabled || atMinScale}>
          <Minus className="size-5" aria-hidden="true" />
        </IconButton>

        <IconButton label="Make overlay bigger" onClick={onBigger} disabled={disabled || atMaxScale}>
          <Plus className="size-5" aria-hidden="true" />
        </IconButton>

        <IconButton label="Reset overlay position and size" onClick={onReset} disabled={disabled || !canReset}>
          <RotateCcw className="size-5" aria-hidden="true" />
        </IconButton>
      </div>
    </div>
  );
}
