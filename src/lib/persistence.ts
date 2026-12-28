/**
 * Storage durability helpers.
 *
 * `navigator.storage.persist()` asks the browser not to evict PoseMatch's
 * IndexedDB photos under storage pressure. It is only requested after the
 * user has actually saved a photo (never on launch), and only once per
 * session. A "no" is normal on browsers that decide automatically — nothing
 * breaks, and photos still work without it.
 */

/** True when an IndexedDB error means the device/browser is out of space. */
export function isQuotaExceededError(error: unknown): boolean {
  if (error === null || typeof error !== 'object') return false;
  const name = (error as { name?: unknown }).name;
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED';
}

let persistRequest: Promise<boolean> | null = null;

/**
 * Asks for persistent storage once per session. Resolves to true when the
 * browser granted it (or already had), false when unavailable or denied.
 */
export function requestPersistentStorage(): Promise<boolean> {
  if (persistRequest) return persistRequest;

  persistRequest = (async () => {
    try {
      const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
      if (!storage || typeof storage.persist !== 'function') return false;
      if (typeof storage.persisted === 'function' && (await storage.persisted())) return true;
      return await storage.persist();
    } catch {
      return false;
    }
  })();

  return persistRequest;
}
