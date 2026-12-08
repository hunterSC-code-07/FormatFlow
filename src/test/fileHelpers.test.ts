import { describe, expect, it } from 'vitest';
import {
  createZipFromArtifacts,
  formatBytes,
  getCompressionRatioText,
  parsePageRanges,
  reorderArray,
} from '../utils/fileHelpers';

describe('fileHelpers', () => {
  it('parses page ranges and throws on out-of-bounds ranges', () => {
    expect(parsePageRanges('1-3, 5', 6)).toEqual([[0, 1, 2], [4]]);
    expect(() => parsePageRanges('1-8', 5)).toThrow(/out of bounds/);
    expect(() => parsePageRanges('4-2', 5)).toThrow(/start greater than end/);
  });

  it('formats byte sizes and compression percentages', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(getCompressionRatioText(1000, 400)).toBe('60% smaller');
  });

  it('reorders items cleanly', () => {
    expect(reorderArray(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
  });

  it('packages duplicate filenames safely into a zip', async () => {
    const zip = await createZipFromArtifacts(
      [
        { id: '1', filename: 'page.pdf', mimeType: 'application/pdf', data: new Uint8Array([1, 2]), size: 2 },
        { id: '2', filename: 'page.pdf', mimeType: 'application/pdf', data: new Uint8Array([3, 4]), size: 2 },
      ],
      'bundle.zip'
    );
    expect(zip.filename).toBe('bundle.zip');
    expect(zip.mimeType).toBe('application/zip');
    expect(zip.size).toBeGreaterThan(20);
  });
});
