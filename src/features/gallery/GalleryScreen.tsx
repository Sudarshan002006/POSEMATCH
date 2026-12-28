import { ArrowLeft, CalendarDays, Camera, Images, RefreshCw, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { Spinner } from '../../components/ui/Spinner';
import { deletePhoto, listPhotos, type StoredPhoto } from '../../lib/db';
import {
  formatPhotoCount,
  formatPhotoDate,
  photoAltText,
  type GalleryPhoto,
} from '../../lib/gallery';
import { PhotoViewer } from './PhotoViewer';

type LoadStatus = 'loading' | 'ready' | 'error';

function releaseUrls(items: GalleryPhoto[]): void {
  for (const item of items) URL.revokeObjectURL(item.url);
}

/**
 * My Photos — the on-device gallery. Photos saved from the camera preview are
 * listed newest-first with thumbnail previews; tapping one opens the viewer
 * for download, share and delete. Nothing here leaves the device.
 */
export function GalleryScreen() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [items, setItems] = useState<GalleryPhoto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /** Object URLs currently owned by this screen; kept in a ref so cleanup can revoke them. */
  const itemsRef = useRef<GalleryPhoto[]>([]);
  const loadRequestRef = useRef(0);

  const fetchPhotos = useCallback(async () => {
    const requestId = ++loadRequestRef.current;

    const next: GalleryPhoto[] = [];
    try {
      const photos = await listPhotos();
      for (const photo of photos) {
        next.push({ photo, url: URL.createObjectURL(photo.blob) });
      }
    } catch {
      releaseUrls(next);
      if (requestId === loadRequestRef.current) setStatus('error');
      return;
    }

    if (requestId !== loadRequestRef.current) {
      releaseUrls(next);
      return;
    }

    releaseUrls(itemsRef.current);
    itemsRef.current = next;
    setItems(next);
    setStatus('ready');
  }, []);

  const loadPhotos = useCallback(async () => {
    setStatus('loading');
    setNotice(null);
    await fetchPhotos();
  }, [fetchPhotos]);

  // Load on mount and release every object URL when leaving the screen.
  useEffect(() => {
    void fetchPhotos();
    return () => {
      loadRequestRef.current += 1;
      releaseUrls(itemsRef.current);
      itemsRef.current = [];
    };
  }, [fetchPhotos]);

  const closeViewer = useCallback(() => setSelectedId(null), []);

  const openViewer = (photo: StoredPhoto) => {
    setNotice(null);
    setSelectedId(photo.id);
  };

  /** Deletes exactly one record, then updates the grid and frees its object URL. */
  const handleDeletePhoto = useCallback(async (photo: StoredPhoto): Promise<void> => {
    await deletePhoto(photo.id);
    const removed = itemsRef.current.find((item) => item.photo.id === photo.id);
    if (removed) URL.revokeObjectURL(removed.url);
    const remaining = itemsRef.current.filter((item) => item.photo.id !== photo.id);
    itemsRef.current = remaining;
    setItems(remaining);
    setSelectedId(null);
    setNotice('Photo deleted from this device.');
  }, []);

  const selected = selectedId ? (items.find((item) => item.photo.id === selectedId) ?? null) : null;
  const subtitle =
    status === 'ready' && items.length > 0
      ? `${formatPhotoCount(items.length)} · Saved on this device`
      : 'Saved on this device';

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 pt-safe pb-safe sm:px-6">
      <div
        className="flex min-h-0 flex-1 flex-col"
        inert={selected ? true : undefined}
        aria-hidden={selected ? true : undefined}
      >
        <header className="flex h-16 shrink-0 items-center gap-1">
          <IconButton label="Back to Home" onClick={() => navigate('/')}>
            <ArrowLeft className="size-5" aria-hidden="true" />
          </IconButton>
          <div className="min-w-0 flex-1 px-2">
            <h1 className="truncate text-lg font-semibold tracking-[-0.01em] text-text">My Photos</h1>
            <p className="truncate text-[13px] text-muted" role="status" aria-live="polite">
              {subtitle}
            </p>
          </div>
        </header>

        <main className="flex flex-1 flex-col pb-8">
          {notice && (
            <p
              role="status"
              aria-live="polite"
              className="mx-auto mb-4 w-fit rounded-full border border-line bg-raised px-3.5 py-1.5 text-center text-[13px] text-muted"
            >
              {notice}
            </p>
          )}

          {status === 'loading' && (
            <div
              className="flex flex-1 flex-col items-center justify-center gap-3 py-20 text-center text-sm text-muted"
              role="status"
              aria-live="polite"
            >
              <Spinner />
              <p>Loading your photos…</p>
            </div>
          )}

          {status === 'error' && (
            <div
              role="alert"
              className="mx-auto flex max-w-sm flex-1 flex-col items-center justify-center py-16 text-center"
            >
              <span
                className="grid size-16 place-items-center rounded-full bg-danger-soft text-danger"
                aria-hidden="true"
              >
                <TriangleAlert className="size-7" />
              </span>
              <h2 className="mt-5 text-lg font-semibold tracking-[-0.01em] text-text">
                Couldn&apos;t open your photos
              </h2>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">
                Your browser couldn&apos;t read the photos saved on this device. Please try again.
              </p>
              <Button variant="secondary" className="mt-5" onClick={() => void loadPhotos()}>
                <RefreshCw className="size-4" aria-hidden="true" />
                Try again
              </Button>
            </div>
          )}

          {status === 'ready' && items.length === 0 && (
            <div className="mx-auto flex max-w-sm flex-1 flex-col items-center justify-center py-14 text-center">
              <span
                className="grid size-16 place-items-center rounded-full bg-raised text-muted"
                aria-hidden="true"
              >
                <Images className="size-7" />
              </span>
              <h2 className="mt-5 text-lg font-semibold tracking-[-0.01em] text-text">No photos yet</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">
                Photos you save from the camera appear here — only on this device.
              </p>
              <Button size="lg" className="mt-6" onClick={() => navigate('/camera')}>
                <Camera className="size-5" aria-hidden="true" />
                Start Posing
              </Button>
            </div>
          )}

          {status === 'ready' && items.length > 0 && (
            <ul
              className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4"
              aria-label="Saved photos"
            >
              {items.map(({ photo, url }) => (
                <li key={photo.id}>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => openViewer(photo)}
                    className="group block w-full overflow-hidden rounded-2xl border border-line bg-surface text-left transition-[transform,border-color] duration-150 hover:border-line-strong active:scale-[0.98]"
                  >
                    <span className="block aspect-square overflow-hidden bg-surface">
                      <img
                        src={url}
                        alt={photoAltText(photo)}
                        loading="lazy"
                        decoding="async"
                        draggable={false}
                        className="h-full w-full object-cover"
                      />
                    </span>
                    <span className="flex items-center gap-1.5 border-t border-line px-3 py-2 text-xs text-muted">
                      <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{formatPhotoDate(photo.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </main>
      </div>

      {selected && (
        <PhotoViewer
          photo={selected.photo}
          url={selected.url}
          onClose={closeViewer}
          onDelete={handleDeletePhoto}
        />
      )}
    </div>
  );
}
