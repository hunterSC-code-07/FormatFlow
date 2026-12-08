import { ProcessedArtifact } from '../types/tools';
import { createBlobUrl, generateId, stripExtension } from '../utils/fileHelpers';

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface CompressImageOptions {
  quality: number; // 0.1 to 1.0
  maxWidthOrHeight?: number;
  outputFormat?: 'original' | 'image/jpeg' | 'image/webp' | 'image/png';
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

export async function compressImageBytes(
  data: Uint8Array,
  originalName: string,
  originalMime: string,
  options: CompressImageOptions
): Promise<ProcessedArtifact> {
  const { img, revoke } = await loadImageElement(data, originalMime);
  try {
    let targetW = img.naturalWidth;
    let targetH = img.naturalHeight;

    if (options.maxWidthOrHeight && options.maxWidthOrHeight > 0) {
      const maxDim = Math.max(targetW, targetH);
      if (maxDim > options.maxWidthOrHeight) {
        const scale = options.maxWidthOrHeight / maxDim;
        targetW = Math.max(1, Math.round(targetW * scale));
        targetH = Math.max(1, Math.round(targetH * scale));
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    const targetMime =
      options.outputFormat && options.outputFormat !== 'original'
        ? options.outputFormat
        : originalMime === 'image/png' || originalMime === 'image/webp'
          ? originalMime
          : 'image/jpeg';

    if (targetMime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const ext = getExtensionForMime(targetMime);
    const outName = `${stripExtension(originalName)}_compressed.${ext}`;
    return canvasToArtifact(
      canvas,
      targetMime,
      options.quality,
      outName,
      data.byteLength,
      `${targetW} × ${targetH} px`
    );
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
  const { img, revoke } = await loadImageElement(data, originalMime);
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

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    const outMime =
      originalMime === 'image/png' || originalMime === 'image/webp'
        ? originalMime
        : 'image/jpeg';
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
  const { img, revoke } = await loadImageElement(data, originalMime);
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

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

    const outMime =
      originalMime === 'image/png' || originalMime === 'image/webp'
        ? originalMime
        : 'image/jpeg';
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
  const { img, revoke } = await loadImageElement(data, originalMime);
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

    ctx.translate(outW / 2, outH / 2);
    if (angle !== 0) {
      ctx.rotate((angle * Math.PI) / 180);
    }
    ctx.scale(options.flipHorizontal ? -1 : 1, options.flipVertical ? -1 : 1);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

    const outMime =
      originalMime === 'image/png' || originalMime === 'image/webp'
        ? originalMime
        : 'image/jpeg';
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

  const { img, revoke } = await loadImageElement(data, originalMime);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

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

    const outMime =
      originalMime === 'image/png' || originalMime === 'image/webp'
        ? originalMime
        : 'image/jpeg';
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
  const { img, revoke } = await loadImageElement(data, originalMime);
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

  const { img, revoke } = await loadImageElement(data, originalMime);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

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

    const outMime =
      originalMime === 'image/png' || originalMime === 'image/webp'
        ? originalMime
        : 'image/jpeg';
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
