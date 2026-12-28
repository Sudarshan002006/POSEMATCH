import { Check, Download, Images, RotateCcw, Share2, TriangleAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { Spinner } from '../../components/ui/Spinner';
import { fitWidthCss } from '../../lib/aspect';
import { savePhoto } from '../../lib/db';
import { isQuotaExceededError, requestPersistentStorage } from '../../lib/persistence';
import { canShareFiles, downloadFile, photoFileName, shareOrDownload } from '../../lib/share';

/** A freshly captured photo, waiting for the user to save, share, or retake. */
export interface CapturedPhoto {
  blob: Blob;
  /** Object URL of the blob for the preview <img>; revoked by CameraScreen. */
  url: string;
  width: number;
  height: number;
  /** True when the frame was mirrored (front camera) to match the preview. */
  mirrored: boolean;
  /** Capture time, ms since 1970 — used for the file name and storage order. */
  createdAt: number;
}

interface ResultViewProps {
  photo: CapturedPhoto;
  onRetake: () => void;
}

type Working = 'primary' | 'secondary' | null;

type LocalCopy = 'saved' | 'quota' | 'unavailable';

/** Extra note when the in-app copy couldn't be kept; the device copy already succeeded. */
const STORAGE_NOTES: Record<LocalCopy, string> = {
  saved: '',
  quota: " PoseMatch storage is full, so the in-app copy wasn't kept.",
  unavailable: " The in-app copy couldn't be kept on this device.",
};

/**
 * Can this browser hand a file to the phone's share/save menu? Checked once
 * with a tiny probe file. True on Android Chrome and iPhone Safari, and also
 * on some desktop browsers (which open the computer's share dialog).
 */
function detectShareSheet(): boolean {
  try {
    return canShareFiles(new File([new Blob()], 'probe.jpg', { type: 'image/jpeg' }));
  } catch {
    return false;
  }
}

type Device = 'iphone' | 'android' | 'other';

/**
 * Which kind of device we are on. Only iPhone/iPad get the share-sheet-first
 * "Save to Gallery" flow, because iOS's share sheet always has "Save Image".
 * Android share menus differ by phone brand and usually have NO "Save to
 * Gallery" entry, so Android saves by downloading instead (see below).
 */
function detectDevice(): Device {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent ?? '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iphone';
  // iPadOS 13+ pretends to be a Mac, but it has a touch screen.
  if (/Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1) return 'iphone';
  if (/Android/i.test(ua)) return 'android';
  return 'other';
}

/**
 * Full-screen preview of the captured photo, laid over the (still live) camera.
 *
 * A web page cannot write straight into the phone's Gallery app, so saving
 * uses the route each device actually supports:
 *
 *   iPhone / iPad (share sheet available)
 *     Save to Gallery  → the iOS share sheet → "Save Image"
 *     Download         → saves a JPG file (Files app → Downloads)
 *   Android
 *     Download photo   → saves a JPG to the Downloads folder. Android share
 *                        menus vary by brand and usually have no "Save to
 *                        Gallery" choice, so downloading is the reliable route;
 *                        the Gallery app lists it under "Downloads".
 *     Share            → opens the phone's share menu (WhatsApp, Photos, …)
 *   Computer
 *     Download photo   → ordinary file download (plus Share where supported)
 *
 * Every successful save also keeps a copy inside PoseMatch (IndexedDB) for the
 * in-app gallery. Retake returns to the camera with all overlay settings intact.
 */
export function ResultView({ photo, onRetake }: ResultViewProps) {
  const [saved, setSaved] = useState(false);
  const [working, setWorking] = useState<Working>(null);
  const [note, setNote] = useState<string | null>(null);
  const [shareSupported] = useState(detectShareSheet);
  const [device] = useState<Device>(detectDevice);

  /** "Save to Gallery" through the iOS share sheet; Android and computers download instead. */
  const primaryIsShare = shareSupported && device === 'iphone';
  /** Secondary action beside Retake: the other export route, when there is one. */
  const secondary = shareSupported ? (primaryIsShare ? 'download' : 'share') : null;

  // Escape closes the preview (same as Retake), unless a save/share is in progress.
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && working === null) onRetake();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onRetake, working]);

  /**
   * Best-effort copy in PoseMatch's own database. The device copy is what the
   * user asked for, so a storage failure never turns the save into an error —
   * it only adds a short note. After the first successful save we ask the
   * browser to keep PoseMatch's data persistent (never on launch).
   */
  const rememberInApp = async (): Promise<LocalCopy> => {
    try {
      await savePhoto({
        blob: photo.blob,
        width: photo.width,
        height: photo.height,
        mirrored: photo.mirrored,
        createdAt: photo.createdAt,
      });
      void requestPersistentStorage();
      return 'saved';
    } catch (error) {
      return isQuotaExceededError(error) ? 'quota' : 'unavailable';
    }
  };

  /** The JPEG file handed to the share sheet / download. Built synchronously. */
  const makeFile = () => new File([photo.blob], photoFileName(photo.createdAt), { type: 'image/jpeg' });

  const handlePrimary = async () => {
    if (working !== null || saved) return;
    setWorking('primary');
    setNote(null);
    try {
      if (primaryIsShare) {
        // Opens the phone's menu right away (still inside the tap). The user picks
        // "Save Image" / "Save to Gallery" there; other apps work too.
        const outcome = await shareOrDownload(makeFile());
        if (outcome === 'cancelled') {
          setNote('Not saved. Tap it again and choose "Save Image" in the share menu.');
          return;
        }
        const copy = await rememberInApp();
        setSaved(true);
        setNote(
          (outcome === 'shared'
            ? 'Saved — open your Photos app to see it.'
            : "Sharing wasn't available, so the photo was saved to Files → Downloads instead.") +
            STORAGE_NOTES[copy],
        );
      } else {
        downloadFile(makeFile());
        const copy = await rememberInApp();
        setSaved(true);
        setNote(
          (device === 'android'
            ? 'Saved to Downloads — open your Gallery → Downloads album, or the Files app.'
            : device === 'iphone'
              ? 'Saved to Files → Downloads.'
              : 'Downloaded to your Downloads folder.') + STORAGE_NOTES[copy],
        );
      }
    } catch {
      setNote("Couldn't save the photo. Please try again.");
    } finally {
      setWorking(null);
    }
  };

  const handleSecondary = async () => {
    if (working !== null || secondary === null) return;
    setWorking('secondary');
    setNote(null);
    try {
      if (secondary === 'download') {
        downloadFile(makeFile());
        const copy = await rememberInApp();
        setNote(
          (device === 'iphone'
            ? 'Download started — open the Files app → Downloads.'
            : 'Download started — look in your Downloads or Files app.') + STORAGE_NOTES[copy],
        );
      } else {
        const outcome = await shareOrDownload(makeFile());
        if (outcome === 'downloaded') {
          const copy = await rememberInApp();
          setNote("Sharing isn't available right now, so the photo was downloaded instead." + STORAGE_NOTES[copy]);
        } else if (outcome === 'shared') {
          setNote('Shared.');
        } else {
          setNote('Not shared. The photo was not sent anywhere.');
        }
      }
    } catch {
      setNote('Something went wrong. Please try again.');
    } finally {
      setWorking(null);
    }
  };

  const helperText = primaryIsShare
    ? 'Opens your share menu — tap "Save Image" to add it to Photos.'
    : device === 'android'
      ? 'Saves a JPG to Downloads — it appears in Gallery → Downloads and the Files app.'
      : device === 'iphone'
        ? 'Saves a JPG to Files → Downloads.'
        : 'Saves a JPG copy to your Downloads folder.';
  const statusText = note ?? (saved ? '' : helperText);
  const primaryLabel = saved ? (primaryIsShare ? 'Saved' : 'Downloaded') : primaryIsShare ? 'Save to Gallery' : 'Download photo';
  const isError = note?.startsWith("Couldn't") || note?.startsWith('Something went wrong');

  return (
    <section
      className="absolute inset-0 z-20 flex animate-fade-in flex-col bg-bg"
      role="dialog"
      aria-modal="true"
      aria-label="Photo preview"
    >
      <header className="flex shrink-0 items-center gap-2 pt-safe pr-safe pl-safe">
        <div className="flex h-16 items-center pl-4">
          <IconButton label="Retake photo" onClick={onRetake}>
            <X className="size-5" aria-hidden="true" />
          </IconButton>
        </div>
        <h2 className="flex h-16 min-w-0 flex-1 items-center justify-center text-sm font-medium text-muted">Preview</h2>
        {/* Empty mirror of the close button keeps the title centered. */}
        <div className="h-16 w-16 shrink-0 pr-4" aria-hidden="true" />
      </header>

      <main className="flex min-h-0 flex-1 items-center justify-center px-3 py-2 [container-type:size]">
        <div
          style={{ aspectRatio: `${photo.width} / ${photo.height}`, width: fitWidthCss(photo.width, photo.height) }}
          className="relative max-h-full max-w-full overflow-hidden rounded-[20px] bg-surface ring-1 ring-line sm:rounded-[28px]"
        >
          <img
            src={photo.url}
            alt="Your captured photo"
            className="h-full w-full animate-fade-in object-cover"
            draggable={false}
          />
        </div>
      </main>

      <footer className="shrink-0 px-4 pb-safe">
        <div className="mx-auto flex w-full max-w-sm flex-col gap-2.5 pt-1 pb-3">
          {isError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-danger/25 bg-danger-soft px-3 py-2.5 text-sm text-text"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
              <p className="min-w-0 flex-1 leading-snug">{note}</p>
            </div>
          )}

          <Button size="lg" className="w-full" onClick={handlePrimary} disabled={working !== null || saved} autoFocus>
            {saved ? (
              <Check className="size-5" aria-hidden="true" />
            ) : working === 'primary' ? (
              <Spinner className="size-5" />
            ) : primaryIsShare ? (
              <Images className="size-5" aria-hidden="true" />
            ) : (
              <Download className="size-5" aria-hidden="true" />
            )}
            {working === 'primary' ? 'Saving…' : primaryLabel}
          </Button>

          <div className="flex gap-2.5">
            <Button variant="secondary" size="lg" className="flex-1" onClick={onRetake}>
              <RotateCcw className="size-5" aria-hidden="true" />
              Retake
            </Button>
            {secondary === 'download' && (
              <Button variant="secondary" size="lg" className="flex-1" onClick={handleSecondary} disabled={working !== null}>
                {working === 'secondary' ? (
                  <Spinner className="size-5" />
                ) : (
                  <Download className="size-5" aria-hidden="true" />
                )}
                Download
              </Button>
            )}
            {secondary === 'share' && (
              <Button variant="secondary" size="lg" className="flex-1" onClick={handleSecondary} disabled={working !== null}>
                {working === 'secondary' ? (
                  <Spinner className="size-5" />
                ) : (
                  <Share2 className="size-5" aria-hidden="true" />
                )}
                Share
              </Button>
            )}
          </div>

          {/* Reserved space keeps the buttons from jumping when the helper text changes. */}
          <p className="min-h-10 text-center text-[13px] leading-snug text-muted" role="status" aria-live="polite">
            {statusText}
          </p>
        </div>
      </footer>
    </section>
  );
}
