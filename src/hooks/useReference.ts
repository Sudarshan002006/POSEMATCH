import { useCallback, useEffect, useRef, useState } from 'react';
import type { StoredReference } from '../lib/db';
import { prepareReference, ReferenceImageError } from '../lib/image';

export interface ReferenceImage {
  /** Object URL of the prepared image — usable as <img src>. */
  url: string;
  /** The normalized image data (kept for saving/cropping in later checkpoints). */
  blob: Blob;
  /** Pixel size of the prepared image, EXIF rotation already applied. */
  width: number;
  height: number;
  name: string;
}

/**
 * Owns the chosen reference photo: turns a picked File into a ready-to-show
 * ReferenceImage, can reopen a saved library reference, remembers a
 * user-friendly error if that fails, and releases old object URLs.
 */
export function useReference() {
  const [reference, setReference] = useState<ReferenceImage | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const urlRef = useRef<string | null>(null);
  /** Like the camera hook: a pick gets a number, and an older, slower pick is ignored. */
  const requestRef = useRef(0);

  // Free the object URL when the camera screen closes (StrictMode-safe: nothing is loaded yet at that point).
  useEffect(() => {
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    };
  }, []);

  /** Resolves to the shown reference, or `null` when the pick failed or was replaced. */
  const loadReference = useCallback(async (file: File): Promise<ReferenceImage | null> => {
    const requestId = ++requestRef.current;
    setError(null);
    setIsProcessing(true);

    try {
      const prepared = await prepareReference(file);
      if (requestId !== requestRef.current) return null; // a newer pick (or unmount) won

      const url = URL.createObjectURL(prepared.blob);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = url;

      const image: ReferenceImage = {
        url,
        blob: prepared.blob,
        width: prepared.width,
        height: prepared.height,
        name: file.name,
      };
      setReference(image);
      return image;
    } catch (err) {
      if (requestId !== requestRef.current) return null;
      setError(
        err instanceof ReferenceImageError
          ? err.message
          : "We couldn't open that photo. Try another one.",
      );
      return null;
    } finally {
      if (requestId === requestRef.current) setIsProcessing(false);
    }
  }, []);

  /** Reopens a previously saved reference from the on-device library. */
  const loadStoredReference = useCallback((stored: StoredReference): ReferenceImage | null => {
    const requestId = ++requestRef.current;
    setError(null);
    setIsProcessing(false);

    try {
      const url = URL.createObjectURL(stored.blob);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = url;

      const image: ReferenceImage = {
        url,
        blob: stored.blob,
        width: stored.width,
        height: stored.height,
        name: stored.name,
      };
      setReference(image);
      return image;
    } catch {
      if (requestId === requestRef.current) {
        setError("We couldn't open that saved reference. Try another one.");
      }
      return null;
    }
  }, []);

  const dismissError = useCallback(() => setError(null), []);

  return { reference, isProcessing, error, loadReference, loadStoredReference, dismissError };
}
