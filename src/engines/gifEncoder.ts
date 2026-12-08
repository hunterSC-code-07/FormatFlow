import { ProcessedArtifact } from '../types/tools';
import { createBlobUrl, generateId, stripExtension } from '../utils/fileHelpers';
import { loadImageElement } from './imageEngine';

export interface AnimatedGifOptions {
  width: number;
  height: number;
  delayMs: number;
  loop: boolean;
  outputName?: string;
}

// 216-color 6x6x6 RGB cube + 40 grayscale/filler entries = 256-entry global color table
function buildPalette256(): Uint8Array {
  const table = new Uint8Array(256 * 3);
  let idx = 0;
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        table[idx++] = Math.round((r * 255) / 5);
        table[idx++] = Math.round((g * 255) / 5);
        table[idx++] = Math.round((b * 255) / 5);
      }
    }
  }
  for (let i = 216; i < 256; i++) {
    const v = Math.round(((i - 216) * 255) / 39);
    table[idx++] = v;
    table[idx++] = v;
    table[idx++] = v;
  }
  return table;
}

export function quantizeRgbaToPaletteIndices(rgba: Uint8ClampedArray): Uint8Array {
  const pixelCount = rgba.length / 4;
  const indices = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const off = i * 4;
    const r = Math.round((rgba[off] / 255) * 5);
    const g = Math.round((rgba[off + 1] / 255) * 5);
    const b = Math.round((rgba[off + 2] / 255) * 5);
    indices[i] = r * 36 + g * 6 + b;
  }
  return indices;
}

export function lzwEncodeGif(indices: Uint8Array, minCodeSize = 8): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const endCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = endCode + 1;
  const maxTableSize = 4096;

  // Use flat Int32Array trie/map or Map<number, number> keyed by (prefix << 12) | suffix
  let dict = new Map<number, number>();
  const resetDict = () => {
    dict = new Map<number, number>();
    codeSize = minCodeSize + 1;
    nextCode = endCode + 1;
  };

  const outBytes: number[] = [];
  let bitBuffer = 0;
  let bitCount = 0;

  const emitCode = (code: number) => {
    bitBuffer |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      outBytes.push(bitBuffer & 0xff);
      bitBuffer >>= 8;
      bitCount -= 8;
    }
  };

  emitCode(clearCode);
  if (indices.length === 0) {
    emitCode(endCode);
  } else {
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = (prefix << 8) | k;
      const hit = dict.get(key);
      if (hit !== undefined) {
        prefix = hit;
      } else {
        emitCode(prefix);
        if (nextCode < maxTableSize) {
          dict.set(key, nextCode++);
          if (nextCode > 1 << codeSize && codeSize < 12) {
            codeSize++;
          }
        } else {
          emitCode(clearCode);
          resetDict();
        }
        prefix = k;
      }
    }
    emitCode(prefix);
    emitCode(endCode);
  }

  if (bitCount > 0) {
    outBytes.push(bitBuffer & 0xff);
  }

  // Split into GIF sub-blocks (max 255 bytes each) + block terminator 0x00
  const blocks: number[] = [minCodeSize];
  for (let i = 0; i < outBytes.length; i += 255) {
    const chunk = outBytes.slice(i, i + 255);
    blocks.push(chunk.length, ...chunk);
  }
  blocks.push(0x00);
  return new Uint8Array(blocks);
}

export function encodeGif89aFromFrames(
  width: number,
  height: number,
  framesRgba: Uint8ClampedArray[],
  delayMs: number,
  loop: boolean
): Uint8Array {
  if (framesRgba.length === 0) {
    throw new Error('At least one frame is required to build an animated GIF.');
  }

  const out: number[] = [];
  const pushBytes = (arr: ArrayLike<number>) => {
    for (let i = 0; i < arr.length; i++) out.push(arr[i]);
  };
  const pushU16 = (val: number) => {
    out.push(val & 0xff, (val >> 8) & 0xff);
  };

  // Header "GIF89a"
  pushBytes([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);

  // Logical Screen Descriptor (Global Color Table 256 colors: 0xF7)
  pushU16(width);
  pushU16(height);
  out.push(0xf7, 0x00, 0x00);

  // Global Color Table
  pushBytes(buildPalette256());

  // Netscape 2.0 Looping Application Extension
  if (loop) {
    pushBytes([
      0x21, 0xff, 0x0b,
      0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
      0x03, 0x01, 0x00, 0x00, 0x00,
    ]);
  }

  const delayCs = Math.max(2, Math.round(delayMs / 10));

  for (const rgba of framesRgba) {
    // Graphic Control Extension
    out.push(0x21, 0xf9, 0x04, 0x04);
    pushU16(delayCs);
    out.push(0x00, 0x00);

    // Image Descriptor
    out.push(0x2c);
    pushU16(0);
    pushU16(0);
    pushU16(width);
    pushU16(height);
    out.push(0x00);

    const indices = quantizeRgbaToPaletteIndices(rgba);
    pushBytes(lzwEncodeGif(indices, 8));
  }

  // GIF Trailer
  out.push(0x3b);
  return new Uint8Array(out);
}

export async function createAnimatedGifFromImages(
  images: Array<{ name: string; mimeType: string; data: Uint8Array }>,
  options: AnimatedGifOptions
): Promise<ProcessedArtifact> {
  if (images.length < 2) {
    throw new Error('Add at least 2 images to create an animated GIF.');
  }

  const w = Math.max(64, Math.min(1280, Math.round(options.width)));
  const h = Math.max(64, Math.min(1280, Math.round(options.height)));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const frames: Uint8ClampedArray[] = [];
  let totalOrig = 0;

  for (const imgInput of images) {
    totalOrig += imgInput.data.byteLength;
    const { img, revoke } = await loadImageElement(imgInput.data, imgInput.mimeType);
    try {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      const scale = Math.min(w / img.naturalWidth, h / img.naturalHeight);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      ctx.drawImage(img, (w - drawW) / 2, (h - drawH) / 2, drawW, drawH);
      frames.push(ctx.getImageData(0, 0, w, h).data);
    } finally {
      revoke();
    }
  }

  const gifBytes = encodeGif89aFromFrames(w, h, frames, options.delayMs, options.loop);
  const name = stripExtension(options.outputName || 'formatflow_animated') + '.gif';

  return {
    id: generateId('gif'),
    filename: name,
    mimeType: 'image/gif',
    data: gifBytes,
    size: gifBytes.byteLength,
    originalSize: totalOrig,
    previewUrl: createBlobUrl(gifBytes, 'image/gif'),
    meta: `${images.length} frames · ${w} × ${h} px · ${options.delayMs}ms/frame`,
  };
}
