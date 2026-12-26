import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Self-timer countdown (3 s / 10 s).
 *
 * Counts against a fixed end time (Date.now() + seconds) instead of counting
 * ticks, so a slow frame or a busy phone never makes the timer run long.
 *
 *   const countdown = useCountdown();
 *   countdown.start(3, () => capture());   // remaining: 3 → 2 → 1 → (capture)
 *   countdown.cancel();
 *   const isRunning = countdown.remaining !== null;
 */
export function useCountdown() {
  /** Whole seconds left while running, or null when idle. */
  const [remaining, setRemaining] = useState<number | null>(null);

  const intervalRef = useRef<number | null>(null);
  const endAtRef = useRef(0);
  const onDoneRef = useRef<(() => void) | null>(null);

  /** Stops ticking without touching state (safe to call from unmount cleanup). */
  const stopTicking = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const cancel = useCallback(() => {
    stopTicking();
    onDoneRef.current = null;
    setRemaining(null);
  }, [stopTicking]);

  const start = useCallback(
    (seconds: number, onDone: () => void) => {
      stopTicking();
      endAtRef.current = Date.now() + seconds * 1000;
      onDoneRef.current = onDone;
      setRemaining(seconds);

      intervalRef.current = window.setInterval(() => {
        const msLeft = endAtRef.current - Date.now();
        if (msLeft <= 0) {
          stopTicking();
          const done = onDoneRef.current;
          onDoneRef.current = null;
          setRemaining(null);
          done?.();
        } else {
          setRemaining(Math.ceil(msLeft / 1000));
        }
      }, 100);
    },
    [stopTicking],
  );

  // Leaving the screen or sending the app to the background (which closes the
  // camera too) cancels a running timer.
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') cancel();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      stopTicking();
      onDoneRef.current = null;
    };
  }, [cancel, stopTicking]);

  return { remaining, start, cancel };
}
