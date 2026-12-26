import { useCallback, useEffect, useRef, useState } from 'react';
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
 * ReferenceImage, remembers a user-friendly error if that fails, and makes
 * sure old object URLs are released.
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

  /** Resolves to `true` when this pick became the shown reference. */
  const loadReference = useCallback(async (file: File): Promise<boolean> => {
    const requestId = ++requestRef.current;
    setError(null);
    setIsProcessing(true);

    try {
      const prepared = await prepareReference(file);
      if (requestId !== requestRef.current) return false; // a newer pick (or unmount) won

      const url = URL.createObjectURL(prepared.blob);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = url;

      setReference({
        url,
        blob: prepared.blob,
        width: prepared.width,
        height: prepared.height,
        name: file.name,
      });
      return true;
    } catch (err) {
      if (requestId !== requestRef.current) return false;
      setError(
        err instanceof ReferenceImageError
          ? err.message
          : "We couldn't open that photo. Try another one.",
      );
      return false;
    } finally {
      if (requestId === requestRef.current) setIsProcessing(false);
    }
  }, []);

  const dismissError = useCallback(() => setError(null), []);

  return { reference, isProcessing, error, loadReference, dismissError };
}
