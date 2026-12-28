import { cn } from '../../lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'lg';

const base =
  'inline-flex select-none items-center justify-center gap-2 rounded-full font-medium ' +
  'transition-[transform,background-color,color,opacity] duration-150 active:scale-[0.98] ' +
  'disabled:pointer-events-none disabled:opacity-40';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-text text-bg hover:bg-text/90',
  secondary: 'border border-line bg-raised text-text hover:bg-raised-hover',
  ghost: 'text-muted hover:bg-raised hover:text-text',
  danger: 'bg-danger text-bg hover:bg-danger/90',
};

const sizes: Record<ButtonSize, string> = {
  md: 'h-12 px-5 text-[15px]',
  lg: 'h-14 px-6 text-base',
};

/**
 * The pill-button look, for elements that can't be a <button> — e.g. a <label>
 * that opens the file picker. <Button> uses this internally too.
 */
export function buttonClassName(options: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  const { variant = 'primary', size = 'md', className } = options;
  return cn(base, variants[variant], sizes[size], className);
}
