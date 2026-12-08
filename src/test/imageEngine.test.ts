import { describe, expect, it } from 'vitest';
import {
  calculateTargetDimensions,
  getExtensionForMime,
  shouldRotateForOrientation,
} from '../engines/imageEngine';
import { compressRgbaToIndexedPng } from '../engines/pngCompressor';

describe('imageEngine helpers', () => {
  it('calculates percentage resize and respects doNotEnlarge', () => {
    expect(
      calculateTargetDimensions(1000, 500, {
        mode: 'percentage',
        percentage: 50,
        maintainAspectRatio: true,
        doNotEnlarge: true,
      })
    ).toEqual({ width: 500, height: 250 });

    expect(
      calculateTargetDimensions(800, 600, {
        mode: 'percentage',
        percentage: 200,
        maintainAspectRatio: true,
        doNotEnlarge: true,
      })
    ).toEqual({ width: 800, height: 600 });
  });

  it('calculates pixel resize with aspect ratio lock', () => {
    expect(
      calculateTargetDimensions(1600, 800, {
        mode: 'pixels',
        width: 800,
        maintainAspectRatio: true,
        doNotEnlarge: true,
      })
    ).toEqual({ width: 800, height: 400 });

    expect(
      calculateTargetDimensions(1000, 1000, {
        mode: 'pixels',
        width: 500,
        height: 300,
        maintainAspectRatio: false,
        doNotEnlarge: false,
      })
    ).toEqual({ width: 500, height: 300 });
  });

  it('filters rotation by image orientation', () => {
    expect(shouldRotateForOrientation(1920, 1080, 'landscape-only')).toBe(true);
    expect(shouldRotateForOrientation(1080, 1920, 'landscape-only')).toBe(false);
    expect(shouldRotateForOrientation(1080, 1920, 'portrait-only')).toBe(true);
    expect(shouldRotateForOrientation(1920, 1080, 'all')).toBe(true);
  });

  it('maps image mime types to file extensions', () => {
    expect(getExtensionForMime('image/png')).toBe('png');
    expect(getExtensionForMime('image/webp')).toBe('webp');
    expect(getExtensionForMime('image/jpeg')).toBe('jpg');
  });

  it('quantizes RGBA buffers into compact 8-bit indexed PNGs', async () => {
    const w = 64;
    const h = 64;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const off = (y * w + x) * 4;
        rgba[off] = (x * 4) % 256;
        rgba[off + 1] = (y * 4) % 256;
        rgba[off + 2] = 128;
        rgba[off + 3] = x < 8 ? 0 : 255;
      }
    }

    const png = await compressRgbaToIndexedPng(rgba, w, h, 0.7);
    // PNG signature: 89 50 4E 47 0D 0A 1A 0A
    expect(Array.from(png.slice(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    // Color type byte in IHDR (index 25) must be 3 (indexed palette)
    expect(png[25]).toBe(3);
    // Must be dramatically smaller than raw 16KB RGBA buffer
    expect(png.byteLength).toBeLessThan(rgba.byteLength / 4);
  });
});
