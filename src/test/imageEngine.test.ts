import { describe, expect, it } from 'vitest';
import {
  calculateTargetDimensions,
  getExtensionForMime,
  shouldRotateForOrientation,
} from '../engines/imageEngine';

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
});
