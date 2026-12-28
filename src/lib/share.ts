/**
 * Sharing and downloading a captured photo.
 *
 * Preferred path: the device's own share sheet (navigator.share with files) —
 * Android Chrome and iOS Safari support this. Everywhere else, or if sharing
 * fails for a reason other than the user cancelling, we fall back to a normal
 * file download.
 */

/** `posematch-20261226-221530.jpg` — readable, sorts by date, unique per second. */
export function photoFileName(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, '0');
  return (
    `posematch-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}.jpg`
  );
}

/**
 * True when this browser can open the share sheet with an image file.
 * Some browsers have navigator.share but cannot share files — canShare() tells.
 */
export function canShareFiles(file: File): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  );
}

/**
 * True when this browser can open its share sheet with an image file.
 * Checked with a tiny probe file because some browsers expose navigator.share
 * but cannot share files.
 */
export function supportsFileSharing(): boolean {
  try {
    return canShareFiles(new File([new Blob()], 'probe.jpg', { type: 'image/jpeg' }));
  } catch {
    return false;
  }
}

/** Saves the file through the browser's normal download mechanism. */
export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser time to start the download before freeing the URL.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

/**
 * Opens the share sheet when possible, otherwise downloads the file.
 * Cancelling the share sheet is NOT treated as a failure (and does not download).
 */
export async function shareOrDownload(file: File): Promise<ShareOutcome> {
  if (canShareFiles(file)) {
    try {
      await navigator.share({ files: [file], title: 'PoseMatch photo' });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return 'cancelled';
      }
      // Any other failure (share not allowed right now…): fall through to download.
    }
  }

  downloadFile(file);
  return 'downloaded';
}
