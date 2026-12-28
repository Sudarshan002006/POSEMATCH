import { CalendarDays, Download, Share2, Trash2, TriangleAlert, X } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { Spinner } from '../../components/ui/Spinner';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { fitWidthCss } from '../../lib/aspect';
import type { StoredPhoto } from '../../lib/db';
import {
  formatDimensions,
  formatPhotoDate,
  photoAltText,
  photoToFile,
} from '../../lib/gallery';
import { downloadFile, shareOrDownload, supportsFileSharing } from '../../lib/share';

interface PhotoViewerProps {
  photo: StoredPhoto;
  /** Object URL for this photo (owned and revoked by GalleryScreen). */
  url: string;
  onClose: () => void;
  /** Deletes the photo from IndexedDB; rejects on failure so the viewer can explain it. */
  onDelete: (photo: StoredPhoto) => Promise<void>;
}

type Working = 'share' | 'delete' | null;

/**
 * Full-screen viewer for one saved photo, opened from My Photos.
 * Download and Share use the same device-friendly paths as the camera preview;
 * deleting always asks for confirmation and removes only this one record.
 */
export function PhotoViewer({ photo, url, onClose, onDelete }: PhotoViewerProps) {
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);

  const [shareSupported] = useState(supportsFileSharing);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [working, setWorking] = useState<Working>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cancelDelete = useCallback(() => {
    setConfirmingDelete(false);
    setError(null);
    requestAnimationFrame(() => deleteButtonRef.current?.focus());
  }, []);

  const handleEscape = useCallback(() => {
    if (working === 'delete') return;
    if (confirmingDelete) {
      cancelDelete();
      return;
    }
    if (working === null) onClose();
  }, [cancelDelete, confirmingDelete, onClose, working]);

  useDialogFocus({ panelRef, initialFocusRef: closeRef, onEscape: handleEscape });

  const handleDownload = () => {
    if (working !== null) return;
    setError(null);
    setStatus(null);
    try {
      downloadFile(photoToFile(photo));
      setStatus('Download started — look in your Downloads or Files app.');
    } catch {
      setError("Couldn't download this photo. Please try again.");
    }
  };

  const handleShare = async () => {
    if (working !== null) return;
    setWorking('share');
    setError(null);
    setStatus(null);
    try {
      const outcome = await shareOrDownload(photoToFile(photo));
      if (outcome === 'shared') {
        setStatus('Shared.');
      } else if (outcome === 'downloaded') {
        setStatus("Sharing isn't available right now, so the photo was downloaded instead.");
      } else {
        setStatus('Not shared. The photo was not sent anywhere.');
      }
    } catch {
      setError("Couldn't share this photo. Please try again.");
    } finally {
      setWorking(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (working !== null) return;
    setWorking('delete');
    setError(null);
    try {
      await onDelete(photo);
    } catch {
      setError("Couldn't delete this photo. Please try again.");
      setWorking(null);
    }
  };

  const askToDelete = () => {
    setConfirmingDelete(true);
    setError(null);
    setStatus(null);
  };

  return (
    <section
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label="Saved photo"
      className="fixed inset-0 z-40 flex animate-fade-in flex-col bg-bg"
    >
      <header className="flex shrink-0 items-center gap-2 pt-safe pr-safe pl-safe">
        <div className="flex h-16 items-center pl-4">
          <IconButton
            ref={closeRef}
            label="Close photo"
            onClick={onClose}
            disabled={working === 'delete'}
          >
            <X className="size-5" aria-hidden="true" />
          </IconButton>
        </div>
        <h2 className="flex h-16 min-w-0 flex-1 items-center justify-center text-sm font-medium text-muted">
          Saved photo
        </h2>
        {/* Empty mirror of the close button keeps the title centered. */}
        <div className="h-16 w-16 shrink-0 pr-4" aria-hidden="true" />
      </header>

      <div className="flex min-h-0 flex-1 items-center justify-center px-3 py-2 [container-type:size]">
        <div
          style={{ aspectRatio: `${photo.width} / ${photo.height}`, width: fitWidthCss(photo.width, photo.height) }}
          className="relative max-h-full max-w-full overflow-hidden rounded-[20px] bg-surface ring-1 ring-line sm:rounded-[28px]"
        >
          <img
            src={url}
            alt={photoAltText(photo)}
            className="h-full w-full animate-fade-in object-cover"
            draggable={false}
          />
        </div>
      </div>

      <footer className="shrink-0 px-4 pb-safe">
        <div className="mx-auto flex w-full max-w-sm flex-col gap-2.5 pt-1 pb-3">
          <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[13px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
              {formatPhotoDate(photo.createdAt)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatDimensions(photo.width, photo.height)}</span>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-danger/25 bg-danger-soft px-3 py-2.5 text-sm text-text"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
              <p className="min-w-0 flex-1 leading-snug">{error}</p>
            </div>
          )}

          {confirmingDelete ? (
            <div
              role="group"
              aria-labelledby="delete-photo-title"
              className="rounded-2xl border border-danger/25 bg-danger-soft p-3.5 text-left"
            >
              <h3 id="delete-photo-title" className="text-[15px] font-semibold text-text">
                Delete this photo?
              </h3>
              <p className="mt-1 text-[13px] leading-snug text-muted">
                It will be removed from this device. This can&apos;t be undone.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <Button
                  variant="secondary"
                  className="w-full"
                  onClick={cancelDelete}
                  disabled={working === 'delete'}
                  autoFocus
                >
                  Keep photo
                </Button>
                <Button
                  variant="danger"
                  className="w-full"
                  onClick={() => void handleConfirmDelete()}
                  disabled={working === 'delete'}
                >
                  {working === 'delete' ? (
                    <Spinner className="size-5" />
                  ) : (
                    <Trash2 className="size-4" aria-hidden="true" />
                  )}
                  {working === 'delete' ? 'Deleting…' : 'Delete photo'}
                </Button>
              </div>
            </div>
          ) : (
            <>
              {shareSupported ? (
                <div className="flex gap-2.5">
                  <Button
                    size="lg"
                    className="flex-1"
                    onClick={handleDownload}
                    disabled={working !== null}
                  >
                    <Download className="size-5" aria-hidden="true" />
                    Download
                  </Button>
                  <Button
                    variant="secondary"
                    size="lg"
                    className="flex-1"
                    onClick={() => void handleShare()}
                    disabled={working !== null}
                  >
                    {working === 'share' ? (
                      <Spinner className="size-5" />
                    ) : (
                      <Share2 className="size-5" aria-hidden="true" />
                    )}
                    {working === 'share' ? 'Sharing…' : 'Share'}
                  </Button>
                </div>
              ) : (
                <Button
                  size="lg"
                  className="w-full"
                  onClick={handleDownload}
                  disabled={working !== null}
                >
                  <Download className="size-5" aria-hidden="true" />
                  Download photo
                </Button>
              )}

              <Button
                ref={deleteButtonRef}
                variant="ghost"
                className="w-full text-danger hover:bg-danger-soft hover:text-danger"
                onClick={askToDelete}
                disabled={working !== null}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                Delete photo
              </Button>
            </>
          )}

          <p
            className="min-h-5 text-center text-[13px] leading-snug text-muted"
            role="status"
            aria-live="polite"
          >
            {status ?? ''}
          </p>
        </div>
      </footer>
    </section>
  );
}
