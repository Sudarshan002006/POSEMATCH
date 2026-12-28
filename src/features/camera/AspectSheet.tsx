import { Check, X } from 'lucide-react';
import { useEffect } from 'react';
import { IconButton } from '../../components/ui/IconButton';
import { ASPECT_RATIOS, type AspectRatio } from '../../lib/aspect';
import { cn } from '../../lib/cn';

interface AspectSheetProps {
  value: AspectRatio;
  onChange: (ratio: AspectRatio) => void;
  onClose: () => void;
}

/** A tiny outline of a photo in the given shape, drawn inside a 36×28 box. */
function ShapeGlyph({ ratio }: { ratio: AspectRatio }) {
  const scale = Math.min(36 / ratio.width, 28 / ratio.height);
  return (
    <span
      aria-hidden="true"
      className="block rounded-[3px] border-[1.5px] border-current"
      style={{ width: ratio.width * scale, height: ratio.height * scale }}
    />
  );
}

/**
 * Bottom sheet for choosing the photo shape (aspect ratio). Five big tiles in
 * one row — each shows a tiny outline in that shape plus the ratio label.
 * Choosing a tile applies it immediately and closes the sheet.
 */
export function AspectSheet({ value, onChange, onClose }: AspectSheetProps) {
  // Escape closes the sheet (keyboard users); the backdrop tap does the same for touch.
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  // Give focus back to the shape button that opened this sheet.
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => previous?.focus();
  }, []);

  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-end sm:justify-center sm:p-4">
      <button
        type="button"
        aria-label="Close photo shape picker"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 animate-fade-in bg-black/60"
      />

      <section
        role="dialog"
        aria-modal="true"
        aria-label="Photo shape"
        className="relative w-full max-w-md animate-fade-up rounded-t-[28px] border-t border-line bg-surface px-4 pt-4 pb-safe shadow-2xl sm:rounded-[28px] sm:border sm:pb-4"
      >
        <div className="mx-auto w-full max-w-sm pb-3">
          <div className="flex items-center justify-between pb-3">
            <div>
              <h2 className="text-base font-semibold text-text">Photo shape</h2>
              <p className="text-[13px] text-muted">{value.name} · {value.label}</p>
            </div>
            <IconButton label="Close photo shape picker" onClick={onClose}>
              <X className="size-5" aria-hidden="true" />
            </IconButton>
          </div>

          <div className="grid grid-cols-5 gap-2" role="group" aria-label="Choose a photo shape">
            {ASPECT_RATIOS.map((ratio) => {
              const selected = ratio.id === value.id;
              return (
                <button
                  key={ratio.id}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${ratio.name} ${ratio.label}`}
                  autoFocus={selected}
                  onClick={() => onChange(ratio)}
                  className={cn(
                    'relative flex h-[84px] flex-col items-center justify-center gap-1.5 rounded-2xl border transition-[transform,background-color,border-color,color] duration-150 active:scale-95',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                    selected
                      ? 'border-accent/60 bg-accent-soft text-accent'
                      : 'border-line bg-raised text-muted hover:bg-raised-hover hover:text-text',
                  )}
                >
                  <span className="flex h-7 w-9 items-center justify-center">
                    <ShapeGlyph ratio={ratio} />
                  </span>
                  <span className="text-xs font-medium tabular-nums">{ratio.label}</span>
                  {selected && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-accent text-bg"
                    >
                      <Check className="size-2.5" strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <p className="pt-3 text-center text-xs leading-snug text-faint">
            The preview, the reference overlay and the saved photo all use this shape.
          </p>
        </div>
      </section>
    </div>
  );
}
