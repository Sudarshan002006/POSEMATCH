import { cn } from '../../lib/cn';

/** Small indeterminate loading ring. Decorative — pair it with visible text or role="status". */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block size-7 animate-spin rounded-full border-2 border-line-strong border-t-accent', className)}
    />
  );
}
