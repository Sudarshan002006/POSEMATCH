import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Accessible name — required, because the button only shows an icon. */
  label: string;
  /** Amber "switched on" look, used for toggle buttons such as the grid. */
  active?: boolean;
}

const base =
  'inline-flex size-12 shrink-0 items-center justify-center rounded-full border ' +
  'transition-[transform,background-color,color,opacity] duration-150 active:scale-95 ' +
  'disabled:pointer-events-none disabled:opacity-40';

const idleTone = 'border-line bg-raised text-text hover:bg-raised-hover';
const activeTone = 'border-accent/40 bg-accent-soft text-accent hover:bg-accent-soft';

/**
 * A round 48×48 px icon button (the minimum comfortable touch target).
 * Pass the icon as children, e.g. <IconButton label="Close"><X /></IconButton>.
 */
export function IconButton({ label, active = false, className, type = 'button', children, ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(base, active ? activeTone : idleTone, className)}
      {...rest}
    >
      {children}
    </button>
  );
}
