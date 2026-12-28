import {
  Check,
  Moon,
  ShieldCheck,
  Sun,
  Vibrate,
  Volume2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { IconButton } from '../../components/ui/IconButton';
import { cn } from '../../lib/cn';
import { isCaptureSoundSupported, isHapticsSupported } from '../../lib/feedback';
import { updateSettings, useSettings, type ThemePreference } from '../../lib/settings';

interface SettingsSheetProps {
  onClose: () => void;
}

const THEMES: ReadonlyArray<{ value: ThemePreference; label: string; icon: LucideIcon }> = [
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'light', label: 'Light', icon: Sun },
];

interface ToggleRowProps {
  icon: LucideIcon;
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}

function ToggleRow({ icon: Icon, label, description, checked, disabled = false, onChange }: ToggleRowProps) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-raised px-4 py-3">
      <span
        className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-muted"
        aria-hidden="true"
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium text-text">{label}</p>
        <p className="text-[13px] leading-snug text-muted">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={disabled ? false : checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-150',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
          'disabled:pointer-events-none disabled:opacity-40',
          checked && !disabled ? 'border-accent/50 bg-accent' : 'border-line-strong bg-raised-hover',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'absolute top-1/2 size-5 -translate-y-1/2 rounded-full transition-[left,background-color] duration-150',
            checked && !disabled
              ? 'left-[calc(100%-1.5rem)] bg-accent-ink'
              : 'left-1 bg-muted',
          )}
        />
      </button>
    </div>
  );
}

/**
 * Bottom sheet (centred dialog on wider screens) for preferences that live
 * only on this device: appearance, shutter sound and haptics.
 */
export function SettingsSheet({ onClose }: SettingsSheetProps) {
  const settings = useSettings();
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const soundSupported = isCaptureSoundSupported();
  const hapticsSupported = isHapticsSupported();

  // Focus the close button, trap Tab inside the sheet, close on Escape, and
  // give focus back to whatever opened the sheet when it unmounts.
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      previous?.focus();
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close settings"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 animate-fade-in bg-black/60"
      />

      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="relative w-full max-w-md animate-fade-up rounded-t-[28px] border-t border-line bg-surface shadow-2xl sm:rounded-[28px] sm:border"
      >
        <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-3">
          <div className="min-w-0">
            <h2 id="settings-title" className="text-lg font-semibold tracking-[-0.01em] text-text">
              Settings
            </h2>
            <p className="text-[13px] text-muted">Saved on this device</p>
          </div>
          <IconButton ref={closeRef} label="Close settings" onClick={onClose}>
            <X className="size-5" aria-hidden="true" />
          </IconButton>
        </div>

        <div className="max-h-[min(78dvh,620px)] space-y-6 overflow-y-auto px-5 pt-2 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] sm:pb-5">
          <section aria-labelledby="settings-appearance">
            <h3
              id="settings-appearance"
              className="mb-2 px-1 text-[11px] font-medium tracking-[0.18em] text-faint uppercase"
            >
              Appearance
            </h3>
            <div className="grid grid-cols-2 gap-2" role="group" aria-labelledby="settings-appearance">
              {THEMES.map(({ value, label, icon: Icon }) => {
                const selected = settings.theme === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => void updateSettings({ theme: value })}
                    className={cn(
                      'flex h-14 items-center gap-2.5 rounded-2xl border px-4 text-[15px] font-medium',
                      'transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.98]',
                      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                      selected
                        ? 'border-accent/50 bg-accent-soft text-accent'
                        : 'border-line bg-raised text-muted hover:bg-raised-hover hover:text-text',
                    )}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                    {label}
                    {selected && <Check className="ml-auto size-4" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </section>

          <section aria-labelledby="settings-capture">
            <h3
              id="settings-capture"
              className="mb-2 px-1 text-[11px] font-medium tracking-[0.18em] text-faint uppercase"
            >
              Capture
            </h3>
            <div className="space-y-2">
              <ToggleRow
                icon={Volume2}
                label="Shutter sound"
                description={
                  soundSupported
                    ? 'Play a soft camera click when a photo is taken.'
                    : 'Not available in this browser.'
                }
                checked={settings.captureSound}
                disabled={!soundSupported}
                onChange={(next) => void updateSettings({ captureSound: next })}
              />
              <ToggleRow
                icon={Vibrate}
                label="Haptic feedback"
                description={
                  hapticsSupported
                    ? 'Vibrate briefly when a photo is taken.'
                    : 'Not available on this device.'
                }
                checked={settings.haptics}
                disabled={!hapticsSupported}
                onChange={(next) => void updateSettings({ haptics: next })}
              />
            </div>
          </section>

          <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-raised px-4 py-3 text-[13px] leading-snug text-muted">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            <p>Photos and preferences stay on this device. No account, no ads, no tracking.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
