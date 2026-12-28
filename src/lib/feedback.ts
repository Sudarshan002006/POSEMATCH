/**
 * Capture feedback: a short camera-shutter click (Web Audio) and a light
 * haptic tap (Vibration API). Both are best-effort: unsupported browsers and
 * blocked audio simply stay silent without interrupting the capture.
 */
import type { AppSettings } from './settings';

/* ------------------------------- sound -------------------------------- */

type AudioContextConstructor = new () => AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & { webkitAudioContext?: AudioContextConstructor };
  return window.AudioContext ?? w.webkitAudioContext ?? null;
}

export function isCaptureSoundSupported(): boolean {
  return getAudioContextConstructor() !== null;
}

let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (audioContext) return audioContext;
  const Constructor = getAudioContextConstructor();
  if (!Constructor) return null;
  try {
    audioContext = new Constructor();
    return audioContext;
  } catch {
    return null;
  }
}

/**
 * Call from a tap/click handler (the shutter) so the browser allows sound
 * later — including after a 3 s / 10 s self-timer when the tap is long gone.
 */
export function primeCaptureAudio(): void {
  const context = getAudioContext();
  if (!context) return;
  if (context.state === 'suspended') {
    void context.resume().catch(() => {
      // Autoplay policy blocked audio — capture still works silently.
    });
  }
}

/** Two quick filtered noise bursts: the familiar "ka-chk" of a camera shutter. */
export function playCaptureSound(): void {
  const context = getAudioContext();
  if (!context) return;
  if (context.state === 'suspended') {
    void context.resume().catch(() => undefined);
  }

  try {
    const now = context.currentTime;
    const click = (start: number, duration: number, frequency: number, volume: number) => {
      const frameCount = Math.max(1, Math.floor(context.sampleRate * duration));
      const buffer = context.createBuffer(1, frameCount, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frameCount; i++) {
        // White noise with a sharp decay envelope.
        const envelope = Math.pow(1 - i / frameCount, 2.2);
        data[i] = (Math.random() * 2 - 1) * envelope;
      }

      const source = context.createBufferSource();
      source.buffer = buffer;

      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = 0.9;

      const gain = context.createGain();
      gain.gain.value = volume;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(context.destination);
      source.start(start);
    };

    click(now, 0.035, 2800, 0.55);
    click(now + 0.065, 0.05, 1800, 0.4);
  } catch {
    // Audio graph unavailable — ignore.
  }
}

/* ------------------------------ haptics ------------------------------- */

export function isHapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/** Short confirming tap; silently ignored on unsupported devices (most iPhones). */
export function vibrateForCapture(): void {
  if (!isHapticsSupported()) return;
  try {
    navigator.vibrate(12);
  } catch {
    // Some browsers throw when vibration is blocked by the user's settings.
  }
}

/** Plays the requested feedback for a completed capture. */
export function triggerCaptureFeedback(settings: Pick<AppSettings, 'captureSound' | 'haptics'>): void {
  if (settings.captureSound) playCaptureSound();
  if (settings.haptics) vibrateForCapture();
}
