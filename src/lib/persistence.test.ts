import { afterEach, describe, expect, it, vi } from 'vitest';
import { isQuotaExceededError } from './persistence';

async function freshRequest() {
  vi.resetModules();
  return (await import('./persistence')).requestPersistentStorage;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('isQuotaExceededError', () => {
  it('recognises browser quota errors', () => {
    expect(isQuotaExceededError(new DOMException('full', 'QuotaExceededError'))).toBe(true);
    expect(isQuotaExceededError(new DOMException('full', 'NS_ERROR_DOM_QUOTA_REACHED'))).toBe(true);
  });

  it('ignores other errors and non-error values', () => {
    expect(isQuotaExceededError(new DOMException('no', 'NotAllowedError'))).toBe(false);
    expect(isQuotaExceededError(new Error('full'))).toBe(false);
    expect(isQuotaExceededError(null)).toBe(false);
    expect(isQuotaExceededError(undefined)).toBe(false);
    expect(isQuotaExceededError('QuotaExceededError')).toBe(false);
  });
});

describe('requestPersistentStorage', () => {
  it('asks once per session and reuses the answer', async () => {
    const persist = vi.fn().mockResolvedValue(true);
    const persisted = vi.fn().mockResolvedValue(false);
    vi.stubGlobal('navigator', { storage: { persist, persisted } });
    const requestPersistentStorage = await freshRequest();

    await expect(requestPersistentStorage()).resolves.toBe(true);
    await expect(requestPersistentStorage()).resolves.toBe(true);
    expect(persisted).toHaveBeenCalledTimes(1);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('skips the request when storage is already persistent', async () => {
    const persist = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('navigator', { storage: { persist, persisted: vi.fn().mockResolvedValue(true) } });
    const requestPersistentStorage = await freshRequest();

    await expect(requestPersistentStorage()).resolves.toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });

  it('handles denial, missing APIs and exceptions gracefully', async () => {
    const persist = vi.fn().mockResolvedValue(false);
    vi.stubGlobal('navigator', { storage: { persist, persisted: vi.fn().mockResolvedValue(false) } });
    const denied = await freshRequest();
    await expect(denied()).resolves.toBe(false);

    vi.stubGlobal('navigator', {});
    const noStorage = await freshRequest();
    await expect(noStorage()).resolves.toBe(false);

    vi.stubGlobal('navigator', {
      storage: {
        persist: vi.fn().mockRejectedValue(new Error('blocked')),
        persisted: vi.fn().mockRejectedValue(new Error('blocked')),
      },
    });
    const throwing = await freshRequest();
    await expect(throwing()).resolves.toBe(false);
  });
});
