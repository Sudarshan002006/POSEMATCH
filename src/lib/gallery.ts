/**
 * Helpers for My Photos (the local gallery).
 *
 * Pure formatting and file-name logic lives here so it can be unit tested;
 * object URLs for thumbnails and the viewer are owned by GalleryScreen.
 */
import type { StoredPhoto } from './db';
import { photoFileName } from './share';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** `Dec 28, 2026 · 14:05` in the device's local time. */
export function formatPhotoDate(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return (
    `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}` +
    ` · ${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/** `1 photo`, `3 photos`. */
export function formatPhotoCount(count: number): string {
  return `${count} ${count === 1 ? 'photo' : 'photos'}`;
}

/** `360 × 480`. */
export function formatDimensions(width: number, height: number): string {
  return `${width} × ${height}`;
}

/** Readable alt text for a saved photo. */
export function photoAltText(photo: StoredPhoto): string {
  return `Saved photo from ${formatPhotoDate(photo.createdAt)}`;
}

/** The downloadable/shareable JPEG file for a photo saved in IndexedDB. */
export function photoToFile(photo: StoredPhoto): File {
  return new File([photo.blob], photoFileName(photo.createdAt), {
    type: photo.blob.type || 'image/jpeg',
  });
}

/** A saved photo together with the object URL used to display it. */
export interface GalleryPhoto {
  photo: StoredPhoto;
  url: string;
}
