import { describe, expect, it } from 'vitest';
import type { StoredPhoto } from './db';
import {
  formatDimensions,
  formatPhotoCount,
  formatPhotoDate,
  photoAltText,
  photoToFile,
} from './gallery';

function makePhoto(overrides: Partial<StoredPhoto> = {}): StoredPhoto {
  return {
    id: 'photo-1',
    blob: new Blob(['jpeg-bytes'], { type: 'image/jpeg' }),
    width: 360,
    height: 480,
    createdAt: new Date(2026, 11, 28, 14, 5, 9).getTime(),
    mirrored: false,
    ...overrides,
  };
}

describe('formatPhotoDate', () => {
  it('formats a local timestamp as a readable date and time', () => {
    expect(formatPhotoDate(new Date(2026, 11, 28, 14, 5).getTime())).toBe('Dec 28, 2026 · 14:05');
  });

  it('pads month days and clock values', () => {
    expect(formatPhotoDate(new Date(2027, 0, 2, 9, 7).getTime())).toBe('Jan 2, 2027 · 09:07');
  });

  it('handles invalid timestamps safely', () => {
    expect(formatPhotoDate(Number.NaN)).toBe('Unknown date');
  });
});

describe('formatPhotoCount', () => {
  it('uses the singular only for one photo', () => {
    expect(formatPhotoCount(0)).toBe('0 photos');
    expect(formatPhotoCount(1)).toBe('1 photo');
    expect(formatPhotoCount(3)).toBe('3 photos');
  });
});

describe('formatDimensions', () => {
  it('shows width × height', () => {
    expect(formatDimensions(360, 480)).toBe('360 × 480');
  });
});

describe('photoToFile', () => {
  it('names the file like a camera download and keeps the JPEG bytes', async () => {
    const photo = makePhoto();
    const file = photoToFile(photo);

    expect(file.name).toBe('posematch-20261228-140509.jpg');
    expect(file.type).toBe('image/jpeg');
    expect(file.size).toBe(photo.blob.size);
    expect(await file.text()).toBe('jpeg-bytes');
  });

  it('falls back to image/jpeg when the stored blob has no type', async () => {
    const photo = makePhoto({ blob: new Blob(['bytes']) });
    const file = photoToFile(photo);

    expect(file.type).toBe('image/jpeg');
    expect(await file.text()).toBe('bytes');
  });
});

describe('photoAltText', () => {
  it('describes the photo with its saved date', () => {
    expect(photoAltText(makePhoto())).toBe('Saved photo from Dec 28, 2026 · 14:05');
  });
});
