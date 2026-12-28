import { Camera, Images, Moon, Settings, Sun } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BrandMark } from '../../components/BrandMark';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { updateSettings, useSettings } from '../../lib/settings';
import { SettingsSheet } from '../settings/SettingsSheet';
import { PoseIllustration } from './PoseIllustration';

/** Landing screen: brand, the promise in one line, and one obvious action. */
export function HomeScreen() {
  const navigate = useNavigate();
  const settings = useSettings();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);

  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
  const ThemeIcon = settings.theme === 'dark' ? Sun : Moon;

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pt-safe pb-safe">
      <div
        className="flex min-h-0 flex-1 flex-col"
        inert={settingsOpen || undefined}
        aria-hidden={settingsOpen || undefined}
      >
        <header className="flex h-16 shrink-0 items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <BrandMark className="size-7 text-text" />
            <span className="text-[15px] font-semibold tracking-[-0.01em]">PoseMatch</span>
          </div>
          <div className="-mr-2 flex items-center gap-1">
            <IconButton
              label={`Switch to ${nextTheme} theme`}
              onClick={() => void updateSettings({ theme: nextTheme })}
            >
              <ThemeIcon className="size-5" aria-hidden="true" />
            </IconButton>
            <IconButton
              ref={settingsButtonRef}
              label="Open settings"
              aria-haspopup="dialog"
              aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen(true)}
            >
              <Settings className="size-5" aria-hidden="true" />
            </IconButton>
          </div>
        </header>

        {/* Vertical rhythm uses clamp(min, preferred, max) so short screens compress gracefully. */}
        <main className="flex flex-1 flex-col items-center justify-center py-[clamp(8px,3dvh,24px)] text-center">
          <PoseIllustration className="mb-[clamp(16px,4dvh,36px)] animate-fade-up md:w-[min(30vw,24dvh,220px)]" />

          <div className="animate-fade-up [animation-delay:90ms]">
            <p className="mb-[clamp(8px,1.6dvh,14px)] text-[11px] font-medium tracking-[0.24em] text-accent uppercase">
              Pose reference camera
            </p>
            <h1 className="text-[clamp(1.85rem,8.6vw,2.5rem)] leading-[1.06] font-semibold tracking-[-0.04em] text-balance">
              Find Your Pose.
              <span className="block text-muted">Capture Your Moment.</span>
            </h1>
            <p className="mx-auto mt-[clamp(10px,2.4dvh,20px)] max-w-[19rem] text-[15px] leading-relaxed text-pretty text-muted">
              Pick a reference photo, see it over your live camera, line up the shot, then capture.
            </p>
          </div>
        </main>

        <footer className="shrink-0 animate-fade-up pb-2 [animation-delay:180ms]">
          <Button size="lg" className="w-full" onClick={() => navigate('/camera')}>
            <Camera className="size-5" aria-hidden="true" />
            Start Posing
          </Button>
          <Button
            variant="secondary"
            className="mt-2.5 w-full"
            onClick={() => navigate('/photos')}
          >
            <Images className="size-5" aria-hidden="true" />
            My Photos
          </Button>
          <p className="mt-3 text-center text-[13px] text-faint">No account needed. Photos stay on this device.</p>
        </footer>
      </div>

      {settingsOpen && <SettingsSheet onClose={closeSettings} />}
    </div>
  );
}
