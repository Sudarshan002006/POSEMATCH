import { Camera } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { BrandMark } from '../../components/BrandMark';
import { Button } from '../../components/ui/Button';
import { PoseIllustration } from './PoseIllustration';

/** Landing screen: brand, the promise in one line, and one obvious action. */
export function HomeScreen() {
  const navigate = useNavigate();

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pt-safe pb-safe">
      <header className="flex h-16 shrink-0 items-center gap-2.5">
        <BrandMark className="size-7 text-text" />
        <span className="text-[15px] font-semibold tracking-[-0.01em]">PoseMatch</span>
      </header>

      {/* Vertical rhythm uses clamp(min, preferred, max) so short screens compress gracefully. */}
      <main className="flex flex-1 flex-col items-center justify-center py-[clamp(8px,3dvh,24px)] text-center">
        <PoseIllustration className="mb-[clamp(16px,4dvh,36px)] animate-fade-up" />

        <div className="animate-fade-up [animation-delay:90ms]">
          <p className="mb-[clamp(8px,1.6dvh,14px)] text-[11px] font-medium uppercase tracking-[0.24em] text-accent">
            Pose reference camera
          </p>
          <h1 className="text-balance text-[clamp(1.85rem,8.6vw,2.5rem)] font-semibold leading-[1.06] tracking-[-0.04em]">
            Find Your Pose.
            <span className="block text-muted">Capture Your Moment.</span>
          </h1>
          <p className="mx-auto mt-[clamp(10px,2.4dvh,20px)] max-w-[19rem] text-pretty text-[15px] leading-relaxed text-muted">
            Pick a reference photo, see it over your live camera, line up the shot, then capture.
          </p>
        </div>
      </main>

      <footer className="shrink-0 animate-fade-up pb-2 [animation-delay:180ms]">
        <Button size="lg" className="w-full" onClick={() => navigate('/camera')}>
          <Camera className="size-5" aria-hidden="true" />
          Start Posing
        </Button>
        <p className="mt-3 text-center text-[13px] text-faint">No account needed. Photos stay on this device.</p>
      </footer>
    </div>
  );
}
