import {
  Ban,
  CameraOff,
  Lock,
  RotateCw,
  ShieldAlert,
  TriangleAlert,
  VideoOff,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import type { CameraErrorInfo, CameraErrorKind } from '../../lib/cameraSupport';

const ICONS: Record<CameraErrorKind, LucideIcon> = {
  denied: ShieldAlert,
  'no-camera': CameraOff,
  busy: VideoOff,
  insecure: Lock,
  unsupported: Ban,
  unknown: TriangleAlert,
};

/** Kinds where pressing "Try Again" can actually fix the problem. */
const RETRYABLE: Record<CameraErrorKind, boolean> = {
  denied: true,
  'no-camera': true,
  busy: true,
  insecure: false,
  unsupported: false,
  unknown: true,
};

interface CameraErrorProps {
  error: CameraErrorInfo;
  onRetry: () => void;
  onBack: () => void;
}

/** Full-screen explanation shown whenever the camera can't be opened. */
export function CameraError({ error, onRetry, onBack }: CameraErrorProps) {
  const Icon = ICONS[error.kind];

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="shrink-0 pt-safe pl-safe">
        <div className="flex h-16 items-center pl-4">
          <IconButton label="Back to Home" onClick={onBack}>
            <X className="size-5" aria-hidden="true" />
          </IconButton>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-6">
        <div className="mb-7 flex size-14 items-center justify-center rounded-2xl border border-line bg-surface text-accent">
          <Icon className="size-6" aria-hidden="true" />
        </div>

        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.03em] text-text">{error.title}</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">{error.message}</p>

        {error.tips.length > 0 && (
          <ul className="mt-6 space-y-3.5 rounded-2xl border border-line bg-surface p-4">
            {error.tips.map((tip) => (
              <li key={tip} className="flex gap-3 text-sm leading-relaxed text-muted">
                <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        )}
      </main>

      <footer className="mx-auto w-full max-w-sm shrink-0 px-6 pb-safe">
        <div className="flex flex-col gap-2 pb-4">
          {RETRYABLE[error.kind] ? (
            <Button size="lg" onClick={onRetry} autoFocus>
              <RotateCw className="size-[18px]" aria-hidden="true" />
              Try Again
            </Button>
          ) : null}
          <Button size="lg" variant={RETRYABLE[error.kind] ? 'ghost' : 'secondary'} onClick={onBack} autoFocus={!RETRYABLE[error.kind]}>
            Back to Home
          </Button>
        </div>
      </footer>
    </div>
  );
}
