import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

type Notice = 'offline-ready' | 'update' | null;

/** How long the "Ready to work offline" message stays before hiding itself. */
const OFFLINE_READY_MS = 4500;
/** How often a running (installed) app asks the server whether a newer version exists. */
const UPDATE_CHECK_MS = 60 * 60 * 1000;

/**
 * Service-worker registration + two small, real notices at the top of the screen:
 *
 *   "Ready to work offline"  — once, the first time the app has been saved for offline use.
 *   "New version ready"      — when a new build has been downloaded in the background;
 *                              tapping "Reload" switches to it right away.
 *
 * Only active in a production build (`npm run build`). In `npm run dev` there is
 * no service worker at all, so development always shows the latest code.
 */
export function PwaStatus() {
  const [notice, setNotice] = useState<Notice>(null);
  const updateRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    if (!import.meta.env.PROD) return;

    let checkTimer: number | undefined;

    const updateSW = registerSW({
      immediate: true,
      onOfflineReady() {
        setNotice('offline-ready');
      },
      onNeedRefresh() {
        setNotice('update');
      },
      onRegisteredSW(_swUrl, registration) {
        // The browser already checks for a new service worker on every page load.
        // An installed app can stay open for days, so also check once an hour.
        if (!registration) return;
        checkTimer = window.setInterval(() => {
          registration.update().catch(() => {
            // Offline or server unreachable — try again on the next tick.
          });
        }, UPDATE_CHECK_MS);
      },
      onRegisterError(error) {
        // Never break the app because offline support isn't available (e.g. a
        // browser with service workers disabled); everything else still works.
        console.warn('[PoseMatch] Offline support could not be switched on:', error);
      },
    });
    updateRef.current = updateSW;

    return () => {
      updateRef.current = null;
      if (checkTimer !== undefined) window.clearInterval(checkTimer);
    };
  }, []);

  useEffect(() => {
    if (notice !== 'offline-ready') return;
    const timer = window.setTimeout(() => setNotice(null), OFFLINE_READY_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  if (!notice) return null;

  const reload = () => {
    void updateRef.current?.(true);
  };

  return (
    // Sits just below the 64 px screen header so it never covers a close button,
    // the photo-shape pill, or the brand mark.
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-[calc(env(safe-area-inset-top)+4.5rem)]">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto flex animate-fade-in items-center gap-1.5 rounded-full border border-line-strong bg-raised py-1.5 pr-1.5 pl-4 text-sm text-text shadow-[0_10px_30px_rgb(0_0_0/0.55)]"
      >
        <span className="whitespace-nowrap">{notice === 'update' ? 'New version ready' : 'Ready to work offline'}</span>
        {notice === 'update' && (
          <button
            type="button"
            onClick={reload}
            className="ml-1 h-9 shrink-0 rounded-full bg-accent px-4 text-sm font-medium text-accent-ink transition-transform duration-150 active:scale-95"
          >
            Reload
          </button>
        )}
        <button
          type="button"
          aria-label="Dismiss"
          title="Dismiss"
          onClick={() => setNotice(null)}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-raised-hover hover:text-text"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
