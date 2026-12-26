import { cn } from '../../lib/cn';

interface PoseIllustrationProps {
  className?: string;
}

/**
 * Home screen artwork: a 3:4 viewfinder card with rule-of-thirds lines and a
 * simple line-art figure. The amber "ghost" behind it drifts into alignment —
 * the whole idea of PoseMatch in one picture. Pure SVG, no image files.
 */
export function PoseIllustration({ className }: PoseIllustrationProps) {
  return (
    <div
      className={cn(
        // 46% of the screen width on phones, but never taller than ~35% of the screen height.
        'relative aspect-[3/4] w-[min(46vw,26dvh,188px)] min-w-[112px] overflow-hidden rounded-[28px] border border-line bg-surface',
        'shadow-[0_30px_70px_-30px_rgba(0,0,0,0.95)]',
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 300 400" className="absolute inset-0 h-full w-full" fill="none">
        <defs>
          {/* One figure, drawn once and reused for both the "you" and "reference" layers. */}
          <g id="pose-figure">
            <circle cx="150" cy="94" r="21" />
            <path d="M150 115v12" />
            <path d="M150 127c-4 27-7 51-9 79" />
            <path d="M148 139c-24-6-40-29-44-59" />
            <path d="M152 139c24 8 38 27 30 49-6 14-18 14-28 4" />
            <path d="M141 206c-11 28-17 52-17 78l-2 54" />
            <path d="M122 338l-20 6" />
            <path d="M141 206c15 24 27 46 31 72l6 60" />
            <path d="M178 338l20 6" />
          </g>
        </defs>

        {/* Rule-of-thirds guides */}
        <g stroke="rgb(255 255 255 / 0.06)" strokeWidth="1">
          <path d="M100 0v400M200 0v400M0 133.33h300M0 266.67h300" />
        </g>

        {/* Amber reference ghost that slowly drifts onto the figure */}
        <g
          className="animate-ghost-drift text-accent"
          stroke="currentColor"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.62"
        >
          <use href="#pose-figure" />
        </g>

        {/* The pose itself */}
        <g className="text-text" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
          <use href="#pose-figure" />
        </g>

        {/* Viewfinder corners */}
        <g stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="text-text/80">
          <path d="M18 44V30a10 10 0 0 1 10-10h16" />
          <path d="M256 20h16a10 10 0 0 1 10 10v14" />
          <path d="M282 356v14a10 10 0 0 1-10 10h-16" />
          <path d="M44 380H28a10 10 0 0 1-10-10v-14" />
        </g>
      </svg>
    </div>
  );
}
