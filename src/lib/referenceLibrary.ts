/**
 * Saved reference library helpers.
 *
 * Every uploaded reference is saved here automatically, but saving is always
 * best-effort: running out of space (or having storage blocked) must never stop
 * the reference from being used on the camera screen.
 */
import {
  deleteReference,
  listReferences,
  saveReference,
  type StoredReference,
} from './db';
import { isQuotaExceededError } from './persistence';

export type NewReference = Omit<StoredReference, 'id'>;

export type AddReferenceResult =
  | { status: 'saved'; reference: StoredReference }
  | { status: 'quota' }
  | { status: 'unavailable' };

/** Saves a reference photo to the library without ever throwing. */
export async function addReferenceToLibrary(input: NewReference): Promise<AddReferenceResult> {
  try {
    const reference = await saveReference(input);
    return { status: 'saved', reference };
  } catch (error) {
    return { status: isQuotaExceededError(error) ? 'quota' : 'unavailable' };
  }
}

/** All saved references, newest first. */
export async function loadReferenceLibrary(): Promise<StoredReference[]> {
  return listReferences();
}

/** Deletes one saved reference. Errors are passed through so the UI can explain them. */
export async function removeReferenceFromLibrary(id: string): Promise<void> {
  await deleteReference(id);
}

/** Short status line shown after auto-saving a reference. */
export function referenceSaveMessage(status: AddReferenceResult['status']): string | null {
  switch (status) {
    case 'saved':
      return 'Saved to your reference library.';
    case 'quota':
      return "Storage is full — this reference wasn't saved to your library, but you can still use it.";
    case 'unavailable':
      return "This reference couldn't be saved to your library, but you can still use it.";
  }
}

/** Friendly display name for a saved reference (file names may be blank). */
export function referenceDisplayName(reference: Pick<StoredReference, 'name'>): string {
  const trimmed = reference.name.trim();
  return trimmed || 'Reference photo';
}
