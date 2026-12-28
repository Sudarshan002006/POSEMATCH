/**
 * On-device storage (IndexedDB, via the tiny `idb` helper).
 *
 * Stores:
 *   photos      — every photo you tap "Save" on (shown in My Photos)
 *   references  — saved pose reference photos (the reference library)
 *   settings    — user preferences (theme, sound, haptics)
 *
 * Version 2 adds the `settings` store. The upgrade only creates stores that are
 * missing — existing `photos` and `references` are never touched, so saved
 * photos survive the migration untouched.
 *
 * Photos never leave the device: there is no server and no sync.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export const DB_NAME = 'posematch';
export const DB_VERSION = 2;

export interface StoredPhoto {
  /** Unique id (crypto.randomUUID when available). */
  id: string;
  /** The JPEG file itself. */
  blob: Blob;
  width: number;
  height: number;
  /** Milliseconds since 1970 — used to sort newest first in the gallery. */
  createdAt: number;
  /** True when the photo came from the mirrored front camera. */
  mirrored: boolean;
}

export interface StoredReference {
  id: string;
  blob: Blob;
  width: number;
  height: number;
  createdAt: number;
  /** Original file name, shown in the gallery. */
  name: string;
}

interface PoseMatchDB extends DBSchema {
  photos: {
    key: string;
    value: StoredPhoto;
    indexes: { byCreatedAt: number };
  };
  references: {
    key: string;
    value: StoredReference;
    indexes: { byCreatedAt: number };
  };
  settings: {
    key: string;
    value: unknown;
  };
}

let dbPromise: Promise<IDBPDatabase<PoseMatchDB>> | null = null;

/** Opens (and on first run, creates) the database. One shared connection per tab. */
function getDB(): Promise<IDBPDatabase<PoseMatchDB>> {
  if (!dbPromise) {
    dbPromise = openDB<PoseMatchDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('photos')) {
          const photos = db.createObjectStore('photos', { keyPath: 'id' });
          photos.createIndex('byCreatedAt', 'createdAt');
        }
        if (!db.objectStoreNames.contains('references')) {
          const references = db.createObjectStore('references', { keyPath: 'id' });
          references.createIndex('byCreatedAt', 'createdAt');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings');
        }
      },
    }).catch((error: unknown) => {
      // Don't cache a failed open (e.g. storage blocked in private mode) — let the next try reconnect.
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Stores a captured photo and returns the saved record (with its new id). */
export async function savePhoto(input: Omit<StoredPhoto, 'id'>): Promise<StoredPhoto> {
  const photo: StoredPhoto = { ...input, id: makeId() };
  const db = await getDB();
  await db.put('photos', photo);
  return photo;
}

/** All saved photos, newest first. */
export async function listPhotos(): Promise<StoredPhoto[]> {
  const db = await getDB();
  return db.getAllFromIndex('photos', 'byCreatedAt').then((photos) => photos.reverse());
}

/** Deletes one saved photo by id. */
export async function deletePhoto(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('photos', id);
}

/** Stores a reference photo in the on-device library and returns the saved record. */
export async function saveReference(input: Omit<StoredReference, 'id'>): Promise<StoredReference> {
  const reference: StoredReference = { ...input, id: makeId() };
  const db = await getDB();
  await db.put('references', reference);
  return reference;
}

/** All saved reference photos, newest first. */
export async function listReferences(): Promise<StoredReference[]> {
  const db = await getDB();
  return db.getAllFromIndex('references', 'byCreatedAt').then((references) => references.reverse());
}

/** Deletes one saved reference by id. */
export async function deleteReference(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('references', id);
}

/** Gets a value from the settings store. */
export async function getSetting<T = unknown>(key: string): Promise<T | undefined> {
  const db = await getDB();
  return db.get('settings', key) as T | undefined;
}

/** Saves a value to the settings store. Resolves once the transaction commits. */
export async function setSetting<T = unknown>(key: string, value: T): Promise<void> {
  const db = await getDB();
  await db.put('settings', value, key);
}
