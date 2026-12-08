import { ProcessedArtifact } from '../types/tools';
import { createBlobUrl, generateId, stripExtension } from '../utils/fileHelpers';
import { loadImageElement } from './imageEngine';

export interface PhotoMemeOptions {
  brightness: number; // 100 = normal
  contrast: number; // 100 = normal
  saturate: number; // 100 = normal
  grayscale: number; // 0..100
  sepia: number; // 0..100
  frameWidth: number; // px
  frameColorHex: string;
  topCaption: string;
  bottomCaption: string;
  captionColorHex: string;
  captionSize: number;
  outputFormat: 'image/jpeg' | 'image/png';
}

export async function renderPhotoEditAndMeme(
  data: Uint8Array,
  originalName: string,
  originalMime: string,
  options: PhotoMemeOptions
): Promise<ProcessedArtifact> {
  const { img, revoke } = await loadImageElement(data, originalMime);
  try {
    const pad = Math.max(0, Math.round(options.frameWidth));
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth + pad * 2;
    canvas.height = img.naturalHeight + pad * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    if (pad > 0) {
      ctx.fillStyle = options.frameColorHex || '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.save();
    ctx.filter = `brightness(${options.brightness}%) contrast(${options.contrast}%) saturate(${options.saturate}%) grayscale(${options.grayscale}%) sepia(${options.sepia}%)`;
    ctx.drawImage(img, pad, pad);
    ctx.restore();

    const drawMemeText = (text: string, y: number, baseline: CanvasTextBaseline) => {
      const clean = text.trim().toUpperCase();
      if (!clean) return;
      const fontSize = Math.max(16, Math.min(140, options.captionSize));
      ctx.font = `900 ${fontSize}px Impact, Arial Black, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = baseline;
      ctx.lineWidth = Math.max(3, Math.round(fontSize / 10));
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = options.captionColorHex || '#ffffff';
      const maxWidth = Math.max(40, img.naturalWidth - 24);
      ctx.strokeText(clean, canvas.width / 2, y, maxWidth);
      ctx.fillText(clean, canvas.width / 2, y, maxWidth);
    };

    drawMemeText(options.topCaption, pad + 18, 'top');
    drawMemeText(options.bottomCaption, canvas.height - pad - 18, 'bottom');

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), options.outputFormat, 0.93)
    );
    if (!blob) throw new Error('Failed to encode edited image.');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const ext = options.outputFormat === 'image/png' ? 'png' : 'jpg';

    return {
      id: generateId('meme'),
      filename: `${stripExtension(originalName)}_edited.${ext}`,
      mimeType: options.outputFormat,
      data: bytes,
      size: bytes.byteLength,
      originalSize: data.byteLength,
      previewUrl: createBlobUrl(bytes, options.outputFormat),
      meta: `${canvas.width} × ${canvas.height} px`,
    };
  } finally {
    revoke();
  }
}
