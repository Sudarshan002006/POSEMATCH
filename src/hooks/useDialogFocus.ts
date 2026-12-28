import { useEffect, useRef, type RefObject } from 'react';

interface DialogFocusOptions {
  /** The dialog panel; Tab is kept inside it. */
  panelRef: RefObject<HTMLElement | null>;
  /** Element to focus when the dialog opens (falls back to the first focusable). */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Called when Escape is pressed. Always uses the latest render's callback. */
  onEscape: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusableIn(panel: HTMLElement): HTMLElement[] {
  return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) => element.getClientRects().length > 0,
  );
}

/**
 * Modal dialog basics shared by the gallery viewer and reference library:
 * focus moves inside on open, Tab cycles within the panel, Escape calls the
 * latest `onEscape`, and focus returns to the opener when the dialog unmounts.
 */
export function useDialogFocus({ panelRef, initialFocusRef, onEscape }: DialogFocusOptions): void {
  const escapeRef = useRef(onEscape);

  useEffect(() => {
    escapeRef.current = onEscape;
  });

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;

    if (initialFocusRef?.current) {
      initialFocusRef.current.focus();
    } else if (panel) {
      const focusable = focusableIn(panel);
      (focusable[0] ?? panel).focus();
    }

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        escapeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const currentPanel = panelRef.current;
      if (!currentPanel) return;

      const focusable = focusableIn(currentPanel);
      if (focusable.length === 0) {
        event.preventDefault();
        currentPanel.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const inside = active instanceof Node && currentPanel.contains(active);

      if (event.shiftKey && (active === first || !inside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !inside)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      previous?.focus();
    };
  }, [initialFocusRef, panelRef]);
}
