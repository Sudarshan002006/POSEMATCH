import { useCallback, useEffect, useRef, useState } from 'react';
import type { StoredReference } from '../lib/db';
import {
  addReferenceToLibrary,
  loadReferenceLibrary,
  removeReferenceFromLibrary,
  type AddReferenceResult,
  type NewReference,
} from '../lib/referenceLibrary';

export type ReferenceLibraryStatus = 'loading' | 'ready' | 'error';

/**
 * Owns the saved reference library for the camera screen: initial load,
 * best-effort auto-save after an upload, and explicit deletion.
 */
export function useReferenceLibrary() {
  const [references, setReferences] = useState<StoredReference[]>([]);
  const [status, setStatus] = useState<ReferenceLibraryStatus>('loading');
  const loadRequestRef = useRef(0);

  const fetchLibrary = useCallback(async () => {
    const requestId = ++loadRequestRef.current;
    try {
      const items = await loadReferenceLibrary();
      if (requestId !== loadRequestRef.current) return;
      setReferences(items);
      setStatus('ready');
    } catch {
      if (requestId !== loadRequestRef.current) return;
      setStatus('error');
    }
  }, []);

  const refresh = useCallback(async () => {
    setStatus('loading');
    await fetchLibrary();
  }, [fetchLibrary]);

  useEffect(() => {
    // IndexedDB is an external system; state updates happen after the async read resolves.
    // oxlint-disable-next-line react/set-state-in-effect
    void fetchLibrary();
    return () => {
      loadRequestRef.current += 1;
    };
  }, [fetchLibrary]);

  /** Never throws: storage problems come back as a status for a gentle note. */
  const add = useCallback(async (input: NewReference): Promise<AddReferenceResult> => {
    const result = await addReferenceToLibrary(input);
    if (result.status === 'saved') {
      setReferences((current) => [
        result.reference,
        ...current.filter((item) => item.id !== result.reference.id),
      ]);
      setStatus('ready');
    }
    return result;
  }, []);

  /** Deletes one saved reference; rejects on failure so the sheet can show an error. */
  const remove = useCallback(async (id: string): Promise<void> => {
    await removeReferenceFromLibrary(id);
    setReferences((current) => current.filter((item) => item.id !== id));
  }, []);

  return { references, status, refresh, add, remove };
}
