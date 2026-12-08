import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { PdfPageThumbnail, ProcessedArtifact } from '../types/tools';
import {
  createZipFromArtifacts,
  generateId,
  parsePageRanges,
  stripExtension,
} from '../utils/fileHelpers';

// Configure pdf.js worker for browser rendering
if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();
}

export interface PdfInput {
  id: string;
  name: string;
  data: Uint8Array;
}

export interface SplitPdfOptions {
  mode: 'ranges' | 'all-pages' | 'fixed-interval';
  ranges?: string;
  interval?: number;
  baseName: string;
  mergeRangesIntoOne?: boolean;
}

export interface PageNumberOptions {
  position:
    | 'bottom-center'
    | 'bottom-left'
    | 'bottom-right'
    | 'top-center'
    | 'top-left'
    | 'top-right';
  startNumber: number;
  fontSize: number;
  margin: number;
  format: 'number' | 'page-of-total';
  colorHex: string;
}

export interface PdfWatermarkOptions {
  text: string;
  opacity: number; // 0.05 to 1
  fontSize: number;
  angle: number;
  colorHex: string;
  position: 'center' | 'tiled';
}

export interface ImagesToPdfOptions {
  pageSize: 'fit' | 'a4' | 'letter';
  orientation: 'portrait' | 'landscape' | 'auto';
  margin: number; // points
  outputName?: string;
}

export interface PdfToImagesOptions {
  format: 'image/jpeg' | 'image/png';
  scale: number;
  quality: number;
  baseName: string;
}

export interface OrganizedPageSpec {
  sourceFileId: string;
  sourcePageIndex: number;
  rotation: number; // additional degrees clockwise (0, 90, 180, 270)
}

function hexToRgbValues(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return { r, g, b };
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    return { r, g, b };
  }
  return { r: 0.2, g: 0.2, b: 0.2 };
}

export async function getPdfPageCount(data: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(data, { ignoreEncryption: true });
  return doc.getPageCount();
}

export async function renderPdfThumbnails(
  sourceFileId: string,
  sourceFileName: string,
  data: Uint8Array,
  scale = 0.35
): Promise<PdfPageThumbnail[]> {
  // Clone the buffer because pdf.js detaches/transfers the underlying ArrayBuffer
  const copy = new Uint8Array(data);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdf = await loadingTask.promise;
  const thumbnails: PdfPageThumbnail[] = [];

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not acquire 2D canvas context for PDF rendering.');
      }

      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      thumbnails.push({
        id: `${sourceFileId}_p${pageNum - 1}`,
        sourceFileId,
        sourceFileName,
        sourcePageIndex: pageNum - 1,
        rotation: 0,
        dataUrl: canvas.toDataURL('image/jpeg', 0.8),
        width: canvas.width,
        height: canvas.height,
      });
    }
  } finally {
    await pdf.cleanup();
    await loadingTask.destroy();
  }

  return thumbnails;
}

export async function mergePdfs(
  inputs: PdfInput[],
  outputName = 'formatflow_merged.pdf'
): Promise<ProcessedArtifact> {
  if (inputs.length === 0) {
    throw new Error('Add at least one PDF file to merge.');
  }

  const merged = await PDFDocument.create();
  let totalOriginalSize = 0;

  for (const input of inputs) {
    totalOriginalSize += input.data.byteLength;
    const src = await PDFDocument.load(input.data, { ignoreEncryption: true });
    const indices = src.getPageIndices();
    const copiedPages = await merged.copyPages(src, indices);
    for (const page of copiedPages) {
      merged.addPage(page);
    }
  }

  const bytes = await merged.save();
  const safeName = outputName.trim() || 'formatflow_merged.pdf';
  return {
    id: generateId('pdf'),
    filename: safeName.endsWith('.pdf') ? safeName : `${safeName}.pdf`,
    mimeType: 'application/pdf',
    data: bytes,
    size: bytes.byteLength,
    originalSize: totalOriginalSize,
    meta: `${merged.getPageCount()} pages total`,
  };
}

export async function splitPdf(
  data: Uint8Array,
  options: SplitPdfOptions
): Promise<ProcessedArtifact[]> {
  const src = await PDFDocument.load(data, { ignoreEncryption: true });
  const totalPages = src.getPageCount();
  const base = stripExtension(options.baseName || 'document');
  let pageGroups: number[][] = [];

  if (options.mode === 'all-pages') {
    pageGroups = Array.from({ length: totalPages }, (_, i) => [i]);
  } else if (options.mode === 'fixed-interval') {
    const step = Math.max(1, Math.floor(options.interval ?? 1));
    for (let i = 0; i < totalPages; i += step) {
      const group: number[] = [];
      for (let j = i; j < Math.min(i + step, totalPages); j++) {
        group.push(j);
      }
      pageGroups.push(group);
    }
  } else {
    pageGroups = parsePageRanges(options.ranges ?? '', totalPages);
    if (options.mergeRangesIntoOne) {
      pageGroups = [pageGroups.flat()];
    }
  }

  const artifacts: ProcessedArtifact[] = [];
  for (let idx = 0; idx < pageGroups.length; idx++) {
    const group = pageGroups[idx];
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, group);
    for (const page of copied) {
      out.addPage(page);
    }
    const bytes = await out.save();
    const firstPage = group[0] + 1;
    const lastPage = group[group.length - 1] + 1;
    const suffix =
      group.length === 1 ? `page_${firstPage}` : `pages_${firstPage}-${lastPage}`;
    artifacts.push({
      id: generateId('split'),
      filename: `${base}_${suffix}.pdf`,
      mimeType: 'application/pdf',
      data: bytes,
      size: bytes.byteLength,
      meta: `${group.length} page${group.length === 1 ? '' : 's'}`,
    });
  }

  return artifacts;
}

export async function removePdfPages(
  data: Uint8Array,
  pageIndicesToRemove: number[],
  outputName = 'trimmed.pdf'
): Promise<ProcessedArtifact> {
  const src = await PDFDocument.load(data, { ignoreEncryption: true });
  const removeSet = new Set(pageIndicesToRemove);
  const keepIndices = src.getPageIndices().filter((i) => !removeSet.has(i));

  if (keepIndices.length === 0) {
    throw new Error('Cannot remove all pages from the PDF. Leave at least one page.');
  }

  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, keepIndices);
  for (const page of copied) {
    out.addPage(page);
  }
  const bytes = await out.save();

  return {
    id: generateId('trim'),
    filename: outputName.endsWith('.pdf') ? outputName : `${outputName}.pdf`,
    mimeType: 'application/pdf',
    data: bytes,
    size: bytes.byteLength,
    originalSize: data.byteLength,
    meta: `${keepIndices.length} page${keepIndices.length === 1 ? '' : 's'} kept`,
  };
}

export async function extractPdfPages(
  data: Uint8Array,
  pageIndicesToExtract: number[],
  baseName: string,
  outputMode: 'single' | 'zip'
): Promise<ProcessedArtifact> {
  if (pageIndicesToExtract.length === 0) {
    throw new Error('Select at least one page to extract.');
  }

  const src = await PDFDocument.load(data, { ignoreEncryption: true });
  const total = src.getPageCount();
  const validIndices = pageIndicesToExtract.filter((i) => i >= 0 && i < total);
  if (validIndices.length === 0) {
    throw new Error('Selected page indices are out of bounds.');
  }

  const cleanBase = stripExtension(baseName || 'document');

  if (outputMode === 'single') {
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, validIndices);
    for (const page of copied) {
      out.addPage(page);
    }
    const bytes = await out.save();
    return {
      id: generateId('extract'),
      filename: `${cleanBase}_extracted.pdf`,
      mimeType: 'application/pdf',
      data: bytes,
      size: bytes.byteLength,
      originalSize: data.byteLength,
      meta: `${validIndices.length} extracted page${validIndices.length === 1 ? '' : 's'}`,
    };
  }

  const individual: ProcessedArtifact[] = [];
  for (const idx of validIndices) {
    const out = await PDFDocument.create();
    const [copied] = await out.copyPages(src, [idx]);
    out.addPage(copied);
    const bytes = await out.save();
    individual.push({
      id: generateId('ext_p'),
      filename: `${cleanBase}_page_${idx + 1}.pdf`,
      mimeType: 'application/pdf',
      data: bytes,
      size: bytes.byteLength,
    });
  }

  return createZipFromArtifacts(individual, `${cleanBase}_extracted_pages.zip`);
}

export async function organizePdfPages(
  sources: PdfInput[],
  specs: OrganizedPageSpec[],
  outputName = 'organized.pdf'
): Promise<ProcessedArtifact> {
  if (specs.length === 0) {
    throw new Error('At least one page must remain in the organized PDF.');
  }

  const loadedMap = new Map<string, PDFDocument>();
  let totalOriginalSize = 0;

  for (const src of sources) {
    totalOriginalSize += src.data.byteLength;
    loadedMap.set(src.id, await PDFDocument.load(src.data, { ignoreEncryption: true }));
  }

  const out = await PDFDocument.create();
  for (const spec of specs) {
    const srcDoc = loadedMap.get(spec.sourceFileId);
    if (!srcDoc) {
      throw new Error(`Missing source PDF for page ${spec.sourcePageIndex + 1}.`);
    }
    const [copied] = await out.copyPages(srcDoc, [spec.sourcePageIndex]);
    if (spec.rotation % 360 !== 0) {
      const currentAngle = copied.getRotation().angle;
      copied.setRotation(degrees((currentAngle + spec.rotation) % 360));
    }
    out.addPage(copied);
  }

  const bytes = await out.save();
  return {
    id: generateId('org'),
    filename: outputName.endsWith('.pdf') ? outputName : `${outputName}.pdf`,
    mimeType: 'application/pdf',
    data: bytes,
    size: bytes.byteLength,
    originalSize: totalOriginalSize,
    meta: `${specs.length} pages`,
  };
}

export async function rotatePdf(
  data: Uint8Array,
  clockwiseDegrees: 90 | 180 | 270,
  outputName: string
): Promise<ProcessedArtifact> {
  const doc = await PDFDocument.load(data, { ignoreEncryption: true });
  for (const page of doc.getPages()) {
    const current = page.getRotation().angle;
    page.setRotation(degrees((current + clockwiseDegrees) % 360));
  }
  const bytes = await doc.save();
  const base = stripExtension(outputName || 'rotated');

  return {
    id: generateId('rot'),
    filename: `${base}_rotated_${clockwiseDegrees}.pdf`,
    mimeType: 'application/pdf',
    data: bytes,
    size: bytes.byteLength,
    originalSize: data.byteLength,
    meta: `Rotated ${clockwiseDegrees}° · ${doc.getPageCount()} pages`,
  };
}

export async function addPageNumbers(
  data: Uint8Array,
  options: PageNumberOptions,
  outputName: string
): Promise<ProcessedArtifact> {
  const doc = await PDFDocument.load(data, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;
  const { r, g, b } = hexToRgbValues(options.colorHex);

  pages.forEach((page, index) => {
    const { width, height } = page.getSize();
    const num = options.startNumber + index;
    const label =
      options.format === 'page-of-total'
        ? `Page ${num} of ${options.startNumber + total - 1}`
        : `${num}`;
    const textWidth = font.widthOfTextAtSize(label, options.fontSize);

    let x = options.margin;
    if (options.position.endsWith('center')) {
      x = (width - textWidth) / 2;
    } else if (options.position.endsWith('right')) {
      x = width - textWidth - options.margin;
    }

    const y = options.position.startsWith('top')
      ? height - options.margin - options.fontSize
      : options.margin;

    page.drawText(label, {
      x: Math.max(8, x),
      y: Math.max(8, y),
      size: options.fontSize,
      font,
      color: rgb(r, g, b),
    });
  });

  const bytes = await doc.save();
  const base = stripExtension(outputName || 'numbered');

  return {
    id: generateId('pnum'),
    filename: `${base}_numbered.pdf`,
    mimeType: 'application/pdf',
    data: bytes,
    size: bytes.byteLength,
    originalSize: data.byteLength,
    meta: `Numbered ${total} pages`,
  };
}

export async function addPdfWatermark(
  data: Uint8Array,
  options: PdfWatermarkOptions,
  outputName: string
): Promise<ProcessedArtifact> {
  if (!options.text.trim()) {
    throw new Error('Watermark text cannot be empty.');
  }

  const doc = await PDFDocument.load(data, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const { r, g, b } = hexToRgbValues(options.colorHex);
  const text = options.text.trim();
  const pages = doc.getPages();

  for (const page of pages) {
    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(text, options.fontSize);

    if (options.position === 'tiled') {
      const stepX = Math.max(textWidth + 80, 180);
      const stepY = Math.max(options.fontSize + 90, 150);
      for (let y = 40; y < height; y += stepY) {
        for (let x = 20; x < width; x += stepX) {
          page.drawText(text, {
            x,
            y,
            size: options.fontSize,
            font,
            color: rgb(r, g, b),
            opacity: options.opacity,
            rotate: degrees(options.angle),
          });
        }
      }
    } else {
      const rad = (options.angle * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const cx = width / 2;
      const cy = height / 2;
      const anchorX = cx - (textWidth / 2) * cos + (options.fontSize * 0.35) * sin;
      const anchorY = cy - (textWidth / 2) * sin - (options.fontSize * 0.35) * cos;

      page.drawText(text, {
        x: anchorX,
        y: anchorY,
        size: options.fontSize,
        font,
        color: rgb(r, g, b),
        opacity: options.opacity,
        rotate: degrees(options.angle),
      });
    }
  }

  const bytes = await doc.save();
  const base = stripExtension(outputName || 'watermarked');

  return {
    id: generateId('wm'),
    filename: `${base}_watermarked.pdf`,
    mimeType: 'application/pdf',
    data: bytes,
    size: bytes.byteLength,
    originalSize: data.byteLength,
    meta: `Watermarked ${pages.length} pages`,
  };
}

function isPngBytes(d: Uint8Array): boolean {
  return d.length >= 8 && d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47;
}

function isJpegBytes(d: Uint8Array): boolean {
  return d.length >= 3 && d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff;
}

export async function imagesToPdf(
  images: Array<{ name: string; mimeType: string; data: Uint8Array }>,
  options: ImagesToPdfOptions
): Promise<ProcessedArtifact> {
  if (images.length === 0) {
    throw new Error('Add at least one image to convert to PDF.');
  }

  const doc = await PDFDocument.create();
  let totalOriginalSize = 0;

  for (const imgInput of images) {
    totalOriginalSize += imgInput.data.byteLength;
    let embedded;
    try {
      if (isPngBytes(imgInput.data) || imgInput.mimeType === 'image/png') {
        embedded = await doc.embedPng(imgInput.data);
      } else if (
        isJpegBytes(imgInput.data) ||
        imgInput.mimeType === 'image/jpeg' ||
        imgInput.mimeType === 'image/jpg'
      ) {
        embedded = await doc.embedJpg(imgInput.data);
      } else {
        const pngBytes = await transcodeBytesToPng(imgInput.data, imgInput.mimeType);
        embedded = await doc.embedPng(pngBytes);
      }
    } catch {
      const pngBytes = await transcodeBytesToPng(imgInput.data, imgInput.mimeType || 'image/png');
      embedded = await doc.embedPng(pngBytes);
    }

    const imgW = embedded.width;
    const imgH = embedded.height;
    const margin = Math.max(0, options.margin);

    let pageW: number;
    let pageH: number;

    if (options.pageSize === 'fit') {
      pageW = imgW + margin * 2;
      pageH = imgH + margin * 2;
    } else {
      const baseDims = options.pageSize === 'a4' ? [595.28, 841.89] : [612, 792];
      const useLandscape =
        options.orientation === 'landscape' ||
        (options.orientation === 'auto' && imgW > imgH);
      pageW = useLandscape ? baseDims[1] : baseDims[0];
      pageH = useLandscape ? baseDims[0] : baseDims[1];
    }

    const page = doc.addPage([pageW, pageH]);
    const availW = Math.max(10, pageW - margin * 2);
    const availH = Math.max(10, pageH - margin * 2);
    const scale = Math.min(availW / imgW, availH / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;

    page.drawImage(embedded, { x, y, width: drawW, height: drawH });
  }

  const bytes = await doc.save();
  const outName = options.outputName?.trim() || 'formatflow_images.pdf';

  return {
    id: generateId('img2pdf'),
    filename: outName.endsWith('.pdf') ? outName : `${outName}.pdf`,
    mimeType: 'application/pdf',
    data: bytes,
    size: bytes.byteLength,
    originalSize: totalOriginalSize,
    meta: `${images.length} image${images.length === 1 ? '' : 's'} → PDF`,
  };
}

async function transcodeBytesToPng(data: Uint8Array, mimeType: string): Promise<Uint8Array> {
  const copy = new Uint8Array(data);
  const blob = new Blob([copy.buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image for PDF embedding.'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not create canvas context.');
    ctx.drawImage(img, 0, 0);
    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!pngBlob) throw new Error('PNG conversion failed.');
    return new Uint8Array(await pngBlob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function pdfToImages(
  data: Uint8Array,
  options: PdfToImagesOptions
): Promise<ProcessedArtifact[]> {
  const copy = new Uint8Array(data);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdf = await loadingTask.promise;
  const base = stripExtension(options.baseName || 'document');
  const ext = options.format === 'image/png' ? 'png' : 'jpg';
  const artifacts: ProcessedArtifact[] = [];

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: options.scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not acquire 2D canvas context.');
      }

      if (options.format === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      await page.render({ canvas, canvasContext: ctx, viewport }).promise;

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), options.format, options.quality)
      );
      if (!blob) {
        throw new Error(`Failed to render page ${pageNum} as image.`);
      }
      const bytes = new Uint8Array(await blob.arrayBuffer());
      artifacts.push({
        id: generateId('pimg'),
        filename: `${base}_page_${pageNum}.${ext}`,
        mimeType: options.format,
        data: bytes,
        size: bytes.byteLength,
        meta: `${canvas.width} × ${canvas.height} px`,
      });
    }
  } finally {
    await pdf.cleanup();
    await loadingTask.destroy();
  }

  return artifacts;
}
