import { describe, expect, it } from 'vitest';
import { MAX_UPLOAD_BYTES, ReferenceImageError, checkFileBasics } from './image';

const file = (type: string, size: number) => ({ type, size });
const MB = 1024 * 1024;

describe('checkFileBasics', () => {
  it('accepts a normal JPEG', () => {
    expect(checkFileBasics(file('image/jpeg', 2 * MB))).toBeNull();
  });

  it('accepts PNG and WebP', () => {
    expect(checkFileBasics(file('image/png', 1 * MB))).toBeNull();
    expect(checkFileBasics(file('image/webp', 1 * MB))).toBeNull();
  });

  it('accepts a missing MIME type (some Android pickers omit it for real photos)', () => {
    expect(checkFileBasics(file('', 500_000))).toBeNull();
    expect(checkFileBasics(file('application/octet-stream', 500_000))).toBeNull();
  });

  it('accepts a file exactly at the size limit', () => {
    expect(checkFileBasics(file('image/png', MAX_UPLOAD_BYTES))).toBeNull();
  });

  it('rejects a PDF with a friendly message', () => {
    const problem = checkFileBasics(file('application/pdf', 100_000));
    expect(problem).toBeInstanceOf(ReferenceImageError);
    expect(problem?.code).toBe('type');
    expect(problem?.message).toMatch(/isn't a photo/i);
  });

  it('rejects SVG files', () => {
    const problem = checkFileBasics(file('image/svg+xml', 5_000));
    expect(problem?.code).toBe('type');
    expect(problem?.message).toMatch(/SVG/i);
  });

  it('rejects empty files', () => {
    expect(checkFileBasics(file('image/jpeg', 0))?.code).toBe('empty');
  });

  it('rejects files over 20 MB and says how big the file is', () => {
    const problem = checkFileBasics(file('image/jpeg', 25 * MB));
    expect(problem?.code).toBe('too-large');
    expect(problem?.message).toContain('25 MB');
    expect(problem?.message).toContain('20 MB');
  });

  it('formats sizes under 10 MB with one decimal', () => {
    const problem = checkFileBasics(file('image/jpeg', 20.5 * MB));
    expect(problem?.message).toContain('20.5 MB');
  });
});
