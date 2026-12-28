import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoredReference } from './db';

vi.mock('./db', () => ({
  saveReference: vi.fn(),
  listReferences: vi.fn(),
  deleteReference: vi.fn(),
}));

const input = {
  blob: new Blob(['ref-bytes'], { type: 'image/png' }),
  width: 512,
  height: 512,
  createdAt: new Date(2026, 11, 28, 12, 0).getTime(),
  name: 'pose.png',
};

const saved: StoredReference = { ...input, id: 'ref-1' };

async function freshLibrary() {
  vi.resetModules();
  const db = await import('./db');
  const library = await import('./referenceLibrary');
  return { db, library };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('addReferenceToLibrary', () => {
  it('saves the reference and returns the stored record', async () => {
    const { db, library } = await freshLibrary();
    vi.mocked(db.saveReference).mockResolvedValue(saved);

    await expect(library.addReferenceToLibrary(input)).resolves.toEqual({
      status: 'saved',
      reference: saved,
    });
    expect(db.saveReference).toHaveBeenCalledWith(input);
  });

  it('reports quota errors instead of throwing', async () => {
    const { db, library } = await freshLibrary();
    vi.mocked(db.saveReference).mockRejectedValue(
      new DOMException('full', 'QuotaExceededError'),
    );

    await expect(library.addReferenceToLibrary(input)).resolves.toEqual({ status: 'quota' });
  });

  it('reports other storage failures instead of throwing', async () => {
    const { db, library } = await freshLibrary();
    vi.mocked(db.saveReference).mockRejectedValue(new Error('storage blocked'));

    await expect(library.addReferenceToLibrary(input)).resolves.toEqual({ status: 'unavailable' });
  });
});

describe('loadReferenceLibrary / removeReferenceFromLibrary', () => {
  it('lists saved references and deletes exactly the requested id', async () => {
    const { db, library } = await freshLibrary();
    vi.mocked(db.listReferences).mockResolvedValue([saved]);
    vi.mocked(db.deleteReference).mockResolvedValue(undefined);

    await expect(library.loadReferenceLibrary()).resolves.toEqual([saved]);
    await library.removeReferenceFromLibrary('ref-1');

    expect(db.listReferences).toHaveBeenCalledTimes(1);
    expect(db.deleteReference).toHaveBeenCalledTimes(1);
    expect(db.deleteReference).toHaveBeenCalledWith('ref-1');
  });

  it('passes deletion errors through so the UI can explain them', async () => {
    const { db, library } = await freshLibrary();
    vi.mocked(db.deleteReference).mockRejectedValue(new Error('delete failed'));

    await expect(library.removeReferenceFromLibrary('ref-1')).rejects.toThrow('delete failed');
  });
});

describe('referenceSaveMessage', () => {
  it('confirms a successful save', async () => {
    const { library } = await freshLibrary();
    expect(library.referenceSaveMessage('saved')).toBe('Saved to your reference library.');
  });

  it('reassures the user that the reference still works when saving fails', async () => {
    const { library } = await freshLibrary();
    const quota = library.referenceSaveMessage('quota');
    const unavailable = library.referenceSaveMessage('unavailable');

    expect(quota).toContain('Storage is full');
    expect(quota).toContain('still use it');
    expect(unavailable).toContain("couldn't be saved");
    expect(unavailable).toContain('still use it');
  });
});

describe('referenceDisplayName', () => {
  it('trims file names and falls back when blank', async () => {
    const { library } = await freshLibrary();
    expect(library.referenceDisplayName({ name: '  pose.png  ' })).toBe('pose.png');
    expect(library.referenceDisplayName({ name: '' })).toBe('Reference photo');
    expect(library.referenceDisplayName({ name: '   ' })).toBe('Reference photo');
  });
});
