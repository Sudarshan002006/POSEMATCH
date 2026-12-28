import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./db', () => ({
  getSetting: vi.fn(),
  setSetting: vi.fn(),
}));

async function freshSettings() {
  vi.resetModules();
  const db = await import('./db');
  const settings = await import('./settings');
  return { db, settings };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('normalizeSettings', () => {
  it('falls back to defaults for missing or invalid stored data', async () => {
    const { settings } = await freshSettings();
    expect(settings.normalizeSettings(undefined)).toEqual(settings.DEFAULT_SETTINGS);
    expect(settings.normalizeSettings(null)).toEqual(settings.DEFAULT_SETTINGS);
    expect(settings.normalizeSettings('light')).toEqual(settings.DEFAULT_SETTINGS);
    expect(settings.normalizeSettings({ theme: 'sepia', captureSound: 'no', haptics: 1 })).toEqual(
      settings.DEFAULT_SETTINGS,
    );
  });

  it('keeps valid choices and fills only the missing fields with defaults', async () => {
    const { settings } = await freshSettings();
    expect(settings.normalizeSettings({ theme: 'light', captureSound: false, haptics: false })).toEqual({
      theme: 'light',
      captureSound: false,
      haptics: false,
    });
    expect(settings.normalizeSettings({ theme: 'light' })).toEqual({
      theme: 'light',
      captureSound: true,
      haptics: true,
    });
    expect(settings.normalizeSettings({ haptics: false })).toEqual({
      theme: 'dark',
      captureSound: true,
      haptics: false,
    });
  });
});

describe('loadSettings', () => {
  it('reads saved preferences from the settings store once', async () => {
    const { db, settings } = await freshSettings();
    vi.mocked(db.getSetting).mockResolvedValue({ theme: 'light', captureSound: false });

    const first = await settings.loadSettings();
    const second = await settings.loadSettings();

    expect(first).toEqual({ theme: 'light', captureSound: false, haptics: true });
    expect(second).toBe(first);
    expect(db.getSetting).toHaveBeenCalledTimes(1);
    expect(settings.getSettingsSnapshot()).toEqual(first);
  });

  it('uses defaults when storage is blocked, without throwing', async () => {
    const { db, settings } = await freshSettings();
    vi.mocked(db.getSetting).mockRejectedValue(new Error('storage blocked'));

    await expect(settings.loadSettings()).resolves.toEqual(settings.DEFAULT_SETTINGS);
    expect(settings.getSettingsSnapshot()).toEqual(settings.DEFAULT_SETTINGS);
  });
});

describe('updateSettings', () => {
  it('applies a change immediately, notifies subscribers, and persists the full object', async () => {
    const { db, settings } = await freshSettings();
    vi.mocked(db.getSetting).mockResolvedValue(undefined);
    vi.mocked(db.setSetting).mockResolvedValue(undefined);

    await settings.loadSettings();
    const listener = vi.fn();
    const unsubscribe = settings.subscribeSettings(listener);

    await settings.updateSettings({ theme: 'light' });
    expect(settings.getSettingsSnapshot()).toEqual({ theme: 'light', captureSound: true, haptics: true });
    expect(db.setSetting).toHaveBeenLastCalledWith('preferences', {
      theme: 'light',
      captureSound: true,
      haptics: true,
    });
    expect(listener).toHaveBeenCalledTimes(1);

    await settings.updateSettings({ captureSound: false });
    expect(settings.getSettingsSnapshot()).toEqual({ theme: 'light', captureSound: false, haptics: true });
    expect(db.setSetting).toHaveBeenLastCalledWith('preferences', {
      theme: 'light',
      captureSound: false,
      haptics: true,
    });
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    await settings.updateSettings({ haptics: false });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('still applies the preference for this session when saving fails', async () => {
    const { db, settings } = await freshSettings();
    vi.mocked(db.getSetting).mockResolvedValue(undefined);
    vi.mocked(db.setSetting).mockRejectedValue(new Error('quota'));

    await expect(settings.updateSettings({ haptics: false })).resolves.toEqual({
      theme: 'dark',
      captureSound: true,
      haptics: false,
    });
    expect(settings.getSettingsSnapshot().haptics).toBe(false);
  });
});

describe('applyTheme', () => {
  it('sets the theme attribute, colour scheme and browser theme colour', async () => {
    const { settings } = await freshSettings();
    const meta = { content: '' };
    const root = { dataset: {} as Record<string, string>, style: {} as Record<string, string> };
    vi.stubGlobal('document', {
      documentElement: root,
      querySelector: (selector: string) => (selector === 'meta[name="theme-color"]' ? meta : null),
    });

    settings.applyTheme('light');
    expect(root.dataset.theme).toBe('light');
    expect(root.style.colorScheme).toBe('light');
    expect(meta.content).toBe(settings.THEME_COLORS.light);

    settings.applyTheme('dark');
    expect(root.dataset.theme).toBe('dark');
    expect(root.style.colorScheme).toBe('dark');
    expect(meta.content).toBe(settings.THEME_COLORS.dark);
  });

  it('is a safe no-op outside the browser', async () => {
    const { settings } = await freshSettings();
    expect(() => settings.applyTheme('light')).not.toThrow();
  });
});
