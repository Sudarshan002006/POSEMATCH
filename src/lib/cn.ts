/**
 * Joins class names and drops falsy values.
 * cn('px-4', isActive && 'bg-accent') → 'px-4 bg-accent'
 */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
