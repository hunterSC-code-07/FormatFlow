import { ProcessedArtifact } from '../types/tools';
import { createBlobUrl, generateId, stripExtension } from '../utils/fileHelpers';
import { compressRgbaToIndexedPng } from './pngCompressor';

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface CompressImageOptions {
  quality: number; // 0.1 to 1.0
  maxWidthOrHeight?: number;
  outputFormat?: 'auto' | 'original' | 'image/jpeg' | 'image/webp' | 'image/png';
}

export interface ResizeImageOptions {
  mode: 'pixels' | 'percentage';
  width?: number;
  height?: number;
  percentage?: number; // e.g. 25, 50, 75 (target scale percentage, or reduction)
  maintainAspectRatio: boolean;
  doNotEnlarge: boolean;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RotateImageOptions {
  degrees: 0 | 90 | 180 | 270;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  orientationFilter: 'all' | 'landscape-only' | 'portrait-only';
}

export type WatermarkGridPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export interface WatermarkImageOptions {
  text: string;
  fontSize: number;
  opacity: number; // 0.1 to 1.0
  colorHex: string;
  position: WatermarkGridPosition;
  margin: number;
}

export interface ConvertImageOptions {
  targetFormat: 'image/jpeg' | 'image/png' | 'image/webp';
  quality: number;
  backgroundHex: string;
}

export interface BlurRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function calculateTargetDimensions(
  origWidth: number,
  origHeight: number,
  options: ResizeImageOptions
): ImageDimensions {
  if (origWidth <= 0 || origHeight <= 0) {
    throw new Error('Image dimensions must be positive.');
  }

  let targetW = origWidth;
  let targetH = origHeight;

  if (options.mode === 'percentage') {
    const pct = Math.max(1, Math.min(400, options.percentage ?? 50));
    targetW = Math.max(1, Math.round((origWidth * pct) / 100));
    targetH = Math.max(1, Math.round((origHeight * pct) / 100));
  } else {
    const reqW = options.width && options.width > 0 ? Math.round(options.width) : undefined;
    const reqH = options.height && options.height > 0 ? Math.round(options.height) : undefined;

    if (options.maintainAspectRatio) {
      if (reqW && !reqH) {
        targetW = reqW;
        targetH = Math.max(1, Math.round((reqW / origWidth) * origHeight));
      } else if (reqH && !reqW) {
        targetH = reqH;
        targetW = Math.max(1, Math.round((reqH / origHeight) * origWidth));
      } else if (reqW && reqH) {
        const scale = Math.min(reqW / origWidth, reqH / origHeight);
        targetW = Math.max(1, Math.round(origWidth * scale));
        targetH = Math.max(1, Math.round(origHeight * scale));
      }
    } else {
      targetW = reqW ?? origWidth;
      targetH = reqH ?? origHeight;
    }
  }

  if (options.doNotEnlarge && (targetW > origWidth || targetH > origHeight)) {
    const downScale = Math.min(origWidth / targetW, origHeight / targetH, 1);
    targetW = Math.max(1, Math.round(targetW * downScale));
    targetH = Math.max(1, Math.round(targetH * downScale));
  }

  return { width: targetW, height: targetH };
}

export function shouldRotateForOrientation(
  width: number,
  height: number,
  filter: RotateImageOptions['orientationFilter']
): boolean {
  if (filter === 'all') return true;
  if (filter === 'landscape-only') return width > height;
  if (filter === 'portrait-only') return height > width;
  return true;
}

export function getExtensionForMime(mimeType: string): string {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  return 'jpg';
}

export async function loadImageElement(
  data: Uint8Array,
  mimeType: string
): Promise<{ img: HTMLImageElement; revoke: () => void }> {
  const url = createBlobUrl(data, mimeType || 'image/png');
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file.'));
    };
    el.src = url;
  });
  return { img, revoke: () => URL.revokeObjectURL(url) };
}

export async function readImageDimensions(
  file: File
): Promise<{ width: number; height: number; previewUrl: string }> {
  const previewUrl = URL.createObjectURL(file);
  const dims = await new Promise<ImageDimensions>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error(`Unable to load image "${file.name}".`));
    img.src = previewUrl;
  });
  return { ...dims, previewUrl };
}

async function canvasToArtifact(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
  filename: string,
  originalSize?: number,
  meta?: string
): Promise<ProcessedArtifact> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), mimeType, quality)
  );
  if (!blob) {
    throw new Error(`Failed to encode image as ${mimeType}.`);
  }
  const data = new Uint8Array(await blob.arrayBuffer());
  return {
    id: generateId('img'),
    filename,
    mimeType,
    data,
    size: data.byteLength,
    originalSize,
    previewUrl: createBlobUrl(data, mimeType),
    meta: meta ?? `${canvas.width} × ${canvas.height} px`,
  };
}

function inferImageMime(originalMime: string, originalName: string): string {
  const mime = originalMime.toLowerCase();
  if (mime === 'image/png' || mime === 'image/webp' || mime === 'image/jpeg') {
    return mime;
  }
  const lowerName = originalName.toLowerCase();
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function hasTransparentPixels(rgba: Uint8ClampedArray): boolean {
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] < 250) return true;
  }
  return false;
}

async function encodeCanvasBytes(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Uint8Array> {
  if (mimeType === 'image/png') {
    const ctx = canvas.getContext('2d');
    const candidates: Uint8Array[] = [];

    if (ctx) {
      try {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        candidates.push(
          await compressRgbaToIndexedPng(imgData.data, canvas.width, canvas.height, quality)
        );
      } catch {
        // Fallback to standard canvas.toBlob if CompressionStream isn't available
      }
    }

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (blob) {
      candidates.push(new Uint8Array(await blob.arrayBuffer()));
    }

    if (candidates.length === 0) throw new Error('Failed to encode PNG.');
    return candidates.reduce((best, cur) => (cur.byteLength < best.byteLength ? cur : best));
  }

  // For JPEG, composite onto white background first so transparent pixels don't turn black
  let targetCanvas = canvas;
  if (mimeType === 'image/jpeg') {
    const opaqueCanvas = document.createElement('canvas');
    opaqueCanvas.width = canvas.width;
    opaqueCanvas.height = canvas.height;
    const oCtx = opaqueCanvas.getContext('2d');
    if (oCtx) {
      oCtx.fillStyle = '#ffffff';
      oCtx.fillRect(0, 0, opaqueCanvas.width, opaqueCanvas.height);
      oCtx.drawImage(canvas, 0, 0);
      targetCanvas = opaqueCanvas;
    }
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    targetCanvas.toBlob((b) => resolve(b), mimeType, quality)
  );
  if (!blob) {
    throw new Error(`Failed to encode image as ${mimeType}.`);
  }
  return new Uint8Array(await blob.arrayBuffer());
}

export async function compressImageBytes(
  data: Uint8Array,
  originalName: string,
  originalMime: string,
  options: CompressImageOptions
): Promise<ProcessedArtifact> {
  const sourceMime = inferImageMime(originalMime, originalName);
  const { img, revoke } = await loadImageElement(data, sourceMime);
  try {
    let targetW = img.naturalWidth;
    let targetH = img.naturalHeight;
    let wasResized = false;

    if (options.maxWidthOrHeight && options.maxWidthOrHeight > 0) {
      const maxDim = Math.max(targetW, targetH);
      if (maxDim > options.maxWidthOrHeight) {
        const scale = options.maxWidthOrHeight / maxDim;
        targetW = Math.max(1, Math.round(targetW * scale));
        targetH = Math.max(1, Math.round(targetH * scale));
        wasResized = true;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const requested = options.outputFormat ?? 'original';
    let bestMime: string;
    let bestBytes: Uint8Array;

    if (requested === 'auto') {
      const rgba = ctx.getImageData(0, 0, targetW, targetH).data;
      const transparent = hasTransparentPixels(rgba);
      const formatCandidates = transparent
        ? ['image/webp', 'image/png']
        : Array.from(new Set(['image/webp', 'image/jpeg', sourceMime]));

      let chosenMime = formatCandidates[0];
      let chosenBytes = await encodeCanvasBytes(canvas, chosenMime, options.quality);

      for (let i = 1; i < formatCandidates.length; i++) {
        const fmt = formatCandidates[i];
        const candidateBytes = await encodeCanvasBytes(canvas, fmt, options.quality);
        if (candidateBytes.byteLength < chosenBytes.byteLength) {
          chosenBytes = candidateBytes;
          chosenMime = fmt;
        }
      }

      if (!wasResized && chosenBytes.byteLength >= data.byteLength) {
        for (const qStep of [Math.min(options.quality * 0.75, 0.6), 0.45, 0.32]) {
          if (qStep >= options.quality) continue;
          for (const fmt of transparent ? ['image/webp', 'image/png'] : ['image/webp', 'image/jpeg']) {
            const candidate = await encodeCanvasBytes(canvas, fmt, qStep);
            if (candidate.byteLength < chosenBytes.byteLength) {
              chosenBytes = candidate;
              chosenMime = fmt;
            }
          }
          if (chosenBytes.byteLength < data.byteLength) break;
        }
      }

      bestMime = chosenMime;
      bestBytes = chosenBytes;
    } else {
      const targetMime = requested === 'original' ? sourceMime : requested;
      let encoded = await encodeCanvasBytes(canvas, targetMime, options.quality);

      // If keeping same format without resizing didn't shrink, adaptively step down lossy quality
      if (
        !wasResized &&
        targetMime === sourceMime &&
        encoded.byteLength >= data.byteLength &&
        (targetMime === 'image/jpeg' || targetMime === 'image/webp')
      ) {
        for (const qStep of [Math.min(options.quality - 0.15, 0.62), 0.48, 0.35]) {
          if (qStep >= options.quality) continue;
          const retry = await encodeCanvasBytes(canvas, targetMime, qStep);
          if (retry.byteLength < encoded.byteLength) {
            encoded = retry;
          }
          if (encoded.byteLength < data.byteLength) break;
        }
      }

      bestMime = targetMime;
      bestBytes = encoded;
    }

    // Never return an inflated file when compressing in-place without resizing
    if (!wasResized && (requested === 'original' || requested === 'auto') && bestBytes.byteLength >= data.byteLength) {
      const ext = getExtensionForMime(sourceMime);
      return {
        id: generateId('img'),
        filename: `${stripExtension(originalName)}_compressed.${ext}`,
        mimeType: sourceMime,
        data: new Uint8Array(data),
        size: data.byteLength,
        originalSize: data.byteLength,
        previewUrl: createBlobUrl(data, sourceMime),
        meta: `${targetW} × ${targetH} px · Already optimal (original kept)`,
      };
    }

    const ext = getExtensionForMime(bestMime);
    const outName = `${stripExtension(originalName)}_compressed.${ext}`;
    return {
      id: generateId('img'),
      filename: outName,
      mimeType: bestMime,
      data: bestBytes,
      size: bestBytes.byteLength,
      originalSize: data.byteLength,
      previewUrl: createBlobUrl(bestBytes, bestMime),
      meta: `${targetW} × ${targetH} px`,
    };
  } finally {
    revoke();
  }
}

export async function resizeImageBytes(
  data: Uint8Array,
  originalName: string,
  originalMime: string,
  options: ResizeImageOptions
): Promise<ProcessedArtifact> {
  const sourceMime = inferImageMime(originalMime, originalName);
  const { img, revoke } = await loadImageElement(data, sourceMime);
  try {
    const { width, height } = calculateTargetDimensions(
      img.naturalWidth,
      img.naturalHeight,
      options
    );
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    const outMime =
      sourceMime === 'image/png' || sourceMime === 'image/webp'
        ? sourceMime
        : 'image/jpeg';
    if (outMime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    const ext = getExtensionForMime(outMime);
    const outName = `${stripExtension(originalName)}_${width}x${height}.${ext}`;
    return canvasToArtifact(canvas, outMime, 0.92, outName, data.byteLength);
  } finally {
    revoke();
  }
}

export async function cropImageBytes(
  data: Uint8Array,
  originalName: string,
  originalMime: string,
  crop: CropRect
): Promise<ProcessedArtifact> {
  const sourceMime = inferImageMime(originalMime, originalName);
  const { img, revoke } = await loadImageElement(data, sourceMime);
  try {
    const sx = Math.max(0, Math.min(Math.round(crop.x), img.naturalWidth - 1));
    const sy = Math.max(0, Math.min(Math.round(crop.y), img.naturalHeight - 1));
    const sw = Math.max(1, Math.min(Math.round(crop.width), img.naturalWidth - sx));
    const sh = Math.max(1, Math.min(Math.round(crop.height), img.naturalHeight - sy));

    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    const outMime =
      sourceMime === 'image/png' || sourceMime === 'image/webp'
        ? sourceMime
        : 'image/jpeg';
    if (outMime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, sw, sh);
    }

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

    const ext = getExtensionForMime(outMime);
    const outName = `${stripExtension(originalName)}_cropped.${ext}`;
    return canvasToArtifact(canvas, outMime, 0.94, outName, data.byteLength);
  } finally {
    revoke();
  }
}

export async function rotateImageBytes(
  data: Uint8Array,
  originalName: string,
  originalMime: string,
  options: RotateImageOptions
): Promise<ProcessedArtifact> {
  const sourceMime = inferImageMime(originalMime, originalName);
  const { img, revoke } = await loadImageElement(data, sourceMime);
  try {
    const applyRotation = shouldRotateForOrientation(
      img.naturalWidth,
      img.naturalHeight,
      options.orientationFilter
    );
    const angle = applyRotation ? options.degrees : 0;
    const swapDims = angle === 90 || angle === 270;
    const outW = swapDims ? img.naturalHeight : img.naturalWidth;
    const outH = swapDims ? img.naturalWidth : img.naturalHeight;

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    const outMime =
      sourceMime === 'image/png' || sourceMime === 'image/webp'
        ? sourceMime
        : 'image/jpeg';
    if (outMime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
    }

    ctx.translate(outW / 2, outH / 2);
    if (angle !== 0) {
      ctx.rotate((angle * Math.PI) / 180);
    }
    ctx.scale(options.flipHorizontal ? -1 : 1, options.flipVertical ? -1 : 1);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

    const ext = getExtensionForMime(outMime);
    const suffix = applyRotation ? `rotated_${angle}` : 'unchanged';
    const outName = `${stripExtension(originalName)}_${suffix}.${ext}`;
    return canvasToArtifact(
      canvas,
      outMime,
      0.92,
      outName,
      data.byteLength,
      applyRotation
        ? `${outW} × ${outH} px (rotated ${angle}°)`
        : `${outW} × ${outH} px (skipped by orientation filter)`
    );
  } finally {
    revoke();
  }
}

export async function watermarkImageBytes(
  data: Uint8Array,
  originalName: string,
  originalMime: string,
  options: WatermarkImageOptions
): Promise<ProcessedArtifact> {
  if (!options.text.trim()) {
    throw new Error('Watermark text cannot be empty.');
  }

  const sourceMime = inferImageMime(originalMime, originalName);
  const { img, revoke } = await loadImageElement(data, sourceMime);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    const outMime =
      sourceMime === 'image/png' || sourceMime === 'image/webp'
        ? sourceMime
        : 'image/jpeg';
    if (outMime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.drawImage(img, 0, 0);

    const text = options.text.trim();
    ctx.save();
    ctx.globalAlpha = Math.max(0.05, Math.min(1, options.opacity));
    ctx.fillStyle = options.colorHex;
    ctx.font = `700 ${options.fontSize}px Inter, system-ui, sans-serif`;
    ctx.textBaseline = 'middle';

    const metrics = ctx.measureText(text);
    const textW = metrics.width;
    const m = Math.max(8, options.margin);

    let x = (canvas.width - textW) / 2;
    let y = canvas.height / 2;

    if (options.position.includes('left')) x = m;
    else if (options.position.includes('right')) x = Math.max(m, canvas.width - textW - m);

    if (options.position.startsWith('top')) y = m + options.fontSize / 2;
    else if (options.position.startsWith('bottom'))
      y = Math.max(m, canvas.height - m - options.fontSize / 2);

    ctx.fillText(text, x, y);
    ctx.restore();

    const ext = getExtensionForMime(outMime);
    const outName = `${stripExtension(originalName)}_watermarked.${ext}`;
    return canvasToArtifact(canvas, outMime, 0.93, outName, data.byteLength);
  } finally {
    revoke();
  }
}

export async function convertImageBytes(
  data: Uint8Array,
  originalName: string,
  originalMime: string,
  options: ConvertImageOptions
): Promise<ProcessedArtifact> {
  const sourceMime = inferImageMime(originalMime, originalName);
  const { img, revoke } = await loadImageElement(data, sourceMime);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 800;
    canvas.height = img.naturalHeight || 600;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    if (options.targetFormat === 'image/jpeg') {
      ctx.fillStyle = options.backgroundHex || '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const ext = getExtensionForMime(options.targetFormat);
    const outName = `${stripExtension(originalName)}.${ext}`;
    return canvasToArtifact(
      canvas,
      options.targetFormat,
      options.quality,
      outName,
      data.byteLength
    );
  } finally {
    revoke();
  }
}

export async function blurImageRegionsBytes(
  data: Uint8Array,
  originalName: string,
  originalMime: string,
  regions: BlurRegion[],
  blurRadius = 18
): Promise<ProcessedArtifact> {
  if (regions.length === 0) {
    throw new Error('Draw at least one region on the image to blur.');
  }

  const sourceMime = inferImageMime(originalMime, originalName);
  const { img, revoke } = await loadImageElement(data, sourceMime);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    const outMime =
      sourceMime === 'image/png' || sourceMime === 'image/webp'
        ? sourceMime
        : 'image/jpeg';
    if (outMime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.drawImage(img, 0, 0);

    // Prepare blurred offscreen copy so filter edges stay crisp inside each region
    const blurredCanvas = document.createElement('canvas');
    blurredCanvas.width = canvas.width;
    blurredCanvas.height = canvas.height;
    const bCtx = blurredCanvas.getContext('2d');
    if (!bCtx) throw new Error('Canvas 2D context unavailable.');

    bCtx.filter = `blur(${Math.max(4, blurRadius)}px)`;
    bCtx.drawImage(img, 0, 0);
    bCtx.filter = 'none';

    for (const r of regions) {
      const rx = Math.max(0, Math.round(r.x));
      const ry = Math.max(0, Math.round(r.y));
      const rw = Math.max(1, Math.min(Math.round(r.width), canvas.width - rx));
      const rh = Math.max(1, Math.min(Math.round(r.height), canvas.height - ry));
      ctx.drawImage(blurredCanvas, rx, ry, rw, rh, rx, ry, rw, rh);
    }

    const ext = getExtensionForMime(outMime);
    const outName = `${stripExtension(originalName)}_blurred.${ext}`;
    return canvasToArtifact(
      canvas,
      outMime,
      0.93,
      outName,
      data.byteLength,
      `${regions.length} blurred region${regions.length === 1 ? '' : 's'}`
    );
  } finally {
    revoke();
  }
}
