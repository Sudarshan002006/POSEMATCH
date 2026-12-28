/**
 * User preferences (theme, shutter sound, haptics), saved locally in the
 * `settings` store of the on-device IndexedDB database.
 *
 * The module keeps one in-memory snapshot so every component sees changes
 * immediately. Components subscribe with `useSettings()`; updates go through
 * `updateSettings()`, which applies the theme right away and persists in the
 * background. If storage is unavailable (private mode, blocked storage) the
 * preference still works for the current session — nothing throws.
 */
import { useSyncExternalStore } from 'react';
import { getSetting, setSetting } from './db';

export type ThemePreference = 'light' | 'dark';

export interface AppSettings {
  theme: ThemePreference;
  captureSound: boolean;
  haptics: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  captureSound: true,
  haptics: true,
};

/** Key inside the `settings` object store. */
export const SETTINGS_KEY = 'preferences';

/** Browser UI colour (meta theme-color / html background) for each theme. */
export const THEME_COLORS: Record<ThemePreference, string> = {
  dark: '#070709',
  light: '#f7f5f0',
};

/** Accepts anything stored in the database and turns it into safe settings. */
export function normalizeSettings(value: unknown): AppSettings {
  const record = value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  return {
    theme: record.theme === 'light' ? 'light' : 'dark',
    captureSound:
      typeof record.captureSound === 'boolean' ? record.captureSound : DEFAULT_SETTINGS.captureSound,
    haptics: typeof record.haptics === 'boolean' ? record.haptics : DEFAULT_SETTINGS.haptics,
  };
}

/** Puts the chosen theme on <html> and keeps the browser chrome colour in sync. */
export function applyTheme(theme: ThemePreference): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = THEME_COLORS[theme];
}

/* --------------------------- reactive store --------------------------- */

let snapshot: AppSettings = DEFAULT_SETTINGS;
let hydration: Promise<AppSettings> | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** Reads saved preferences once (safe to call from several places). */
export function loadSettings(): Promise<AppSettings> {
  if (!hydration) {
    hydration = (async () => {
      let stored: unknown;
      try {
        stored = await getSetting<unknown>(SETTINGS_KEY);
      } catch {
        // Storage blocked or unavailable — fall back to defaults.
        stored = undefined;
      }
      snapshot = normalizeSettings(stored);
      applyTheme(snapshot.theme);
      emit();
      return snapshot;
    })();
  }
  return hydration;
}

/** Applies a partial change immediately and saves the full settings object. */
export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  await loadSettings();
  const next = normalizeSettings({ ...snapshot, ...patch });
  snapshot = next;
  applyTheme(next.theme);
  emit();
  try {
    await setSetting(SETTINGS_KEY, next);
  } catch {
    // Storage unavailable — keep the in-memory preference for this session.
  }
  return next;
}

export function subscribeSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSettingsSnapshot(): AppSettings {
  return snapshot;
}

/** Current preferences; re-renders the component whenever they change. */
export function useSettings(): AppSettings {
  return useSyncExternalStore(subscribeSettings, getSettingsSnapshot, getSettingsSnapshot);
}
