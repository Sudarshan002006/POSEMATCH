import type { ReactNode, Ref, RefObject } from 'react';
import { Spinner } from '../../components/ui/Spinner';
import { fitWidthCss, type AspectRatio } from '../../lib/aspect';
import { cn } from '../../lib/cn';
import { ThirdsGrid } from './ThirdsGrid';

interface CameraStageProps {
  stageRef: Ref<HTMLDivElement>;
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Shape of the stage (and of the saved photo): 3:4, 1:1, 4:3, 9:16, 16:9. */
  aspect: AspectRatio;
  /** Front camera previews are mirrored so moving right feels like moving right. */
  mirrored: boolean;
  /** True while the stream is opening — we hide the black video and show a spinner. */
  loading: boolean;
  showGrid: boolean;
  /** Extra layers drawn on top of the video (the reference overlay). */
  children?: ReactNode;
  /** Heads-up layer drawn above the grid (the self-timer countdown). */
  hud?: ReactNode;
}

/**
 * The camera view. A frame of the chosen shape whose size adapts to the free
 * space: width = min(available width, aspect × available height). `cqw`/`cqh`
 * are container query units (1% of the parent <main> box), which lets CSS
 * solve this for us (see lib/aspect.ts → fitWidthCss).
 *
 * Layer order, bottom → top: video · reference overlay (children) · thirds
 * grid · countdown (hud) · loading cover. Everything above the video is DOM
 * only and is never part of a captured photo — captures read the <video>
 * element's pixels directly (see lib/capture.ts).
 */
export function CameraStage({
  stageRef,
  videoRef,
  aspect,
  mirrored,
  loading,
  showGrid,
  children,
  hud,
}: CameraStageProps) {
  return (
    <div
      ref={stageRef}
      data-aspect={aspect.id}
      style={{ aspectRatio: `${aspect.width} / ${aspect.height}`, width: fitWidthCss(aspect.width, aspect.height) }}
      className="relative max-h-full max-w-full overflow-hidden rounded-[20px] bg-surface ring-1 ring-line transition-[width,aspect-ratio] duration-300 sm:rounded-[28px]"
    >
      <video
        ref={videoRef}
        className={cn(
          'absolute inset-0 h-full w-full object-cover transition-opacity duration-300',
          mirrored && '-scale-x-100',
          loading && 'opacity-0',
        )}
        autoPlay
        playsInline
        muted
        aria-label={mirrored ? 'Mirrored front camera preview' : 'Rear camera preview'}
      />

      {children}

      {showGrid && <ThirdsGrid />}

      {hud}

      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-surface" role="status" aria-live="polite">
          <Spinner />
          <span className="sr-only">Starting camera…</span>
        </div>
      )}
    </div>
  );
}
