import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFRadioGroup,
  PDFTextField,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { ProcessedArtifact } from '../types/tools';
import { generateId, stripExtension } from '../utils/fileHelpers';

// Ensure pdf.js worker is configured
if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();
}

export interface DetectedFormField {
  name: string;
  kind: 'text' | 'checkbox' | 'dropdown' | 'radio';
  value: string | boolean;
  options?: string[];
}

export interface NewFormFieldSpec {
  id: string;
  name: string;
  kind: 'text' | 'checkbox' | 'dropdown';
  pageIndex: number; // 0-based
  x: number;
  y: number;
  width: number;
  height: number;
  options?: string[];
}

export interface SignPdfOptions {
  signaturePngBytes: Uint8Array;
  signerName: string;
  signerEmail: string;
  level: 'SES' | 'AES';
  reason?: string;
  pageIndex: number; // 0-based
  xPercent: number; // 0..100 from left
  yPercent: number; // 0..100 from top
  widthPt: number;
  includeAuditTrailPage: boolean;
}

export interface PdfRedactionBox {
  id: string;
  pageIndex: number; // 0-based
  // Normalized 0..1 coordinates from top-left of rendered page
  xNorm: number;
  yNorm: number;
  wNorm: number;
  hNorm: number;
  label?: string;
}

export type SmartRedactCategory = 'email' | 'phone' | 'ssn' | 'card' | 'ip';

export interface PdfAnnotationItem {
  id: string;
  kind: 'text' | 'rect';
  pageIndex: number;
  xNorm: number;
  yNorm: number;
  wNorm?: number;
  hNorm?: number;
  text?: string;
  fontSize?: number;
  colorHex: string;
  opacity: number;
}

export interface DiffLine {
  type: 'unchanged' | 'added' | 'removed';
  text: string;
}

function hexToRgbTuple(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16) / 255,
      g: parseInt(clean.slice(2, 4), 16) / 255,
      b: parseInt(clean.slice(4, 6), 16) / 255,
    };
  }
  return { r: 0.1, g: 0.1, b: 0.1 };
}

export async function computeSha256Hex(data: Uint8Array): Promise<string> {
  const copy = new Uint8Array(data);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function inspectPdfFormFields(data: Uint8Array): Promise<DetectedFormField[]> {
  const doc = await PDFDocument.load(data, { ignoreEncryption: true });
  const form = doc.getForm();
  const fields = form.getFields();
  const detected: DetectedFormField[] = [];

  for (const field of fields) {
    const name = field.getName();
    if (field instanceof PDFTextField) {
      detected.push({ name, kind: 'text', value: field.getText() ?? '' });
    } else if (field instanceof PDFCheckBox) {
      detected.push({ name, kind: 'checkbox', value: field.isChecked() });
    } else if (field instanceof PDFDropdown) {
      const selected = field.getSelected();
      detected.push({
        name,
        kind: 'dropdown',
        value: selected[0] ?? '',
        options: field.getOptions(),
      });
    } else if (field instanceof PDFRadioGroup) {
      detected.push({
        name,
        kind: 'radio',
        value: field.getSelected() ?? '',
        options: field.getOptions(),
      });
    }
  }

  return detected;
}

export async function fillAndBuildPdfForm(
  data: Uint8Array,
  values: Record<string, string | boolean>,
  newFields: NewFormFieldSpec[],
  flatten: boolean,
  baseName: string
): Promise<ProcessedArtifact> {
  const doc = await PDFDocument.load(data, { ignoreEncryption: true });
  const form = doc.getForm();
  const pages = doc.getPages();

  for (const spec of newFields) {
    const page = pages[Math.min(Math.max(0, spec.pageIndex), pages.length - 1)];
    if (!page) continue;
    const fieldName = spec.name.trim() || `field_${spec.id}`;

    if (spec.kind === 'text') {
      const tf = form.createTextField(fieldName);
      tf.addToPage(page, {
        x: spec.x,
        y: spec.y,
        width: spec.width,
        height: spec.height,
      });
    } else if (spec.kind === 'checkbox') {
      const cb = form.createCheckBox(fieldName);
      cb.addToPage(page, {
        x: spec.x,
        y: spec.y,
        width: spec.width,
        height: spec.height,
      });
    } else if (spec.kind === 'dropdown') {
      const dd = form.createDropdown(fieldName);
      dd.addOptions(spec.options?.length ? spec.options : ['Option A', 'Option B']);
      dd.addToPage(page, {
        x: spec.x,
        y: spec.y,
        width: spec.width,
        height: spec.height,
      });
    }
  }

  for (const [name, val] of Object.entries(values)) {
    try {
      const field = form.getField(name);
      if (field instanceof PDFTextField && typeof val === 'string') {
        field.setText(val);
      } else if (field instanceof PDFCheckBox && typeof val === 'boolean') {
        if (val) field.check();
        else field.uncheck();
      } else if (field instanceof PDFDropdown && typeof val === 'string' && val) {
        field.select(val);
      } else if (field instanceof PDFRadioGroup && typeof val === 'string' && val) {
        field.select(val);
      }
    } catch {
      // Ignore fields that are absent
    }
  }

  if (flatten) {
    form.flatten();
  }

  const outBytes = await doc.save();
  const clean = stripExtension(baseName || 'form');
  return {
    id: generateId('form'),
    filename: `${clean}_form.pdf`,
    mimeType: 'application/pdf',
    data: outBytes,
    size: outBytes.byteLength,
    originalSize: data.byteLength,
    meta: `${form.getFields().length} form field(s)${flatten ? ' · flattened' : ''}`,
  };
}

export async function signPdfDocument(
  data: Uint8Array,
  options: SignPdfOptions,
  baseName: string
): Promise<{ signedPdf: ProcessedArtifact; auditJson: ProcessedArtifact }> {
  if (!options.signerName.trim()) {
    throw new Error('Signer name is required.');
  }

  const docHash = await computeSha256Hex(data);
  const signedAt = new Date().toISOString();
  const verificationId = generateId('sig').toUpperCase();

  const doc = await PDFDocument.load(data, { ignoreEncryption: true });
  const pages = doc.getPages();
  const targetIdx = Math.min(Math.max(0, options.pageIndex), pages.length - 1);
  const page = pages[targetIdx];
  const { width: pageW, height: pageH } = page.getSize();

  const sigImg = await doc.embedPng(options.signaturePngBytes);
  const aspect = sigImg.height / Math.max(1, sigImg.width);
  const drawW = Math.max(60, Math.min(options.widthPt, pageW * 0.7));
  const drawH = drawW * aspect;

  const x = Math.max(12, Math.min((options.xPercent / 100) * pageW, pageW - drawW - 12));
  const yTop = (options.yPercent / 100) * pageH;
  const y = Math.max(24, pageH - yTop - drawH);

  page.drawImage(sigImg, { x, y, width: drawW, height: drawH });

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);

  const caption = `${options.level} Signed by ${options.signerName.trim()} · ${signedAt.slice(0, 10)}`;
  page.drawText(caption, {
    x,
    y: Math.max(8, y - 11),
    size: 7.5,
    font,
    color: rgb(0.25, 0.3, 0.4),
  });

  if (options.includeAuditTrailPage || options.level === 'AES') {
    const certPage = doc.addPage([595.28, 841.89]);
    certPage.drawText('FormatFlow Electronic Signature Certificate', {
      x: 48,
      y: 775,
      size: 18,
      font: boldFont,
      color: rgb(0.15, 0.2, 0.45),
    });

    const rows = [
      `Verification ID: ${verificationId}`,
      `Signature Level: ${options.level} (${
        options.level === 'AES'
          ? 'Advanced Electronic Signature with SHA-256 Integrity Digest'
          : 'Simple Electronic Signature'
      })`,
      `Signer Name: ${options.signerName.trim()}`,
      `Signer Email: ${options.signerEmail.trim() || 'Not specified'}`,
      `Reason: ${options.reason?.trim() || 'Document Approval'}`,
      `Signed Timestamp (UTC): ${signedAt}`,
      `Original Document SHA-256:`,
      `${docHash}`,
    ];

    let curY = 730;
    for (const row of rows) {
      certPage.drawText(row, {
        x: 48,
        y: curY,
        size: row === docHash ? 9 : 11,
        font: row.includes(':') ? boldFont : font,
        color: rgb(0.15, 0.18, 0.24),
      });
      curY -= 24;
    }

    certPage.drawText('Embedded Signature Specimen:', {
      x: 48,
      y: curY - 12,
      size: 10,
      font: boldFont,
      color: rgb(0.3, 0.35, 0.45),
    });
    certPage.drawImage(sigImg, {
      x: 48,
      y: Math.max(80, curY - 24 - drawH),
      width: drawW,
      height: drawH,
    });
  }

  const outBytes = await doc.save();
  const clean = stripExtension(baseName || 'document');

  const auditPayload = {
    verificationId,
    level: options.level,
    signerName: options.signerName.trim(),
    signerEmail: options.signerEmail.trim() || null,
    reason: options.reason?.trim() || 'Document Approval',
    signedAtUtc: signedAt,
    sourceSha256: docHash,
    signedPageNumber: targetIdx + 1,
  };
  const auditBytes = new TextEncoder().encode(JSON.stringify(auditPayload, null, 2));

  return {
    signedPdf: {
      id: generateId('signed'),
      filename: `${clean}_signed_${options.level.toLowerCase()}.pdf`,
      mimeType: 'application/pdf',
      data: outBytes,
      size: outBytes.byteLength,
      originalSize: data.byteLength,
      meta: `${options.level} Signature · ${verificationId}`,
    },
    auditJson: {
      id: generateId('audit'),
      filename: `${clean}_audit_trail.json`,
      mimeType: 'application/json',
      data: auditBytes,
      size: auditBytes.byteLength,
      meta: 'Cryptographic Audit Trail',
    },
  };
}

const PII_REGEX_MAP: Record<SmartRedactCategory, RegExp> = {
  email: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
  phone: /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}/g,
  ssn: /\b\d{3}-\d{2}-\d{4}\b/g,
  card: /\b(?:\d{4}[-\s]?){3}\d{4}\b/g,
  ip: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
};

export async function scanPdfPiiMatches(
  data: Uint8Array,
  categories: SmartRedactCategory[],
  customTerms: string[] = []
): Promise<PdfRedactionBox[]> {
  const copy = new Uint8Array(data);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdf = await loadingTask.promise;
  const boxes: PdfRedactionBox[] = [];

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();

      for (const item of textContent.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const text = item.str;
        let matchedLabel: string | null = null;

        for (const cat of categories) {
          const re = new RegExp(PII_REGEX_MAP[cat].source, 'g');
          if (re.test(text)) {
            matchedLabel = cat.toUpperCase();
            break;
          }
        }
        if (!matchedLabel) {
          for (const term of customTerms) {
            const trimmed = term.trim();
            if (trimmed && text.toLowerCase().includes(trimmed.toLowerCase())) {
              matchedLabel = `Term:${trimmed}`;
              break;
            }
          }
        }

        if (matchedLabel) {
          // pdf.js transform: [scaleX, skewY, skewX, scaleY, tx, ty]
          const tx = item.transform[4];
          const ty = item.transform[5];
          const itemH = Math.max(10, Math.abs(item.height || item.transform[3] || 12));
          const itemW = Math.max(16, item.width || text.length * 6);

          const xNorm = Math.max(0, Math.min(1, tx / viewport.width));
          const yBottomNorm = ty / viewport.height;
          const hNorm = Math.min(0.15, (itemH * 1.25) / viewport.height);
          const yNorm = Math.max(0, Math.min(1 - hNorm, 1 - yBottomNorm - hNorm * 0.85));
          const wNorm = Math.min(1 - xNorm, itemW / viewport.width);

          boxes.push({
            id: generateId('pii'),
            pageIndex: pageNum - 1,
            xNorm,
            yNorm,
            wNorm: Math.max(0.02, wNorm),
            hNorm: Math.max(0.015, hNorm),
            label: matchedLabel,
          });
        }
      }
    }
  } finally {
    await pdf.cleanup();
    await loadingTask.destroy();
  }

  return boxes;
}

export async function redactPdfRegions(
  data: Uint8Array,
  regions: PdfRedactionBox[],
  flattenRedactedPages: boolean,
  baseName: string
): Promise<ProcessedArtifact> {
  if (regions.length === 0) {
    throw new Error('Mark at least one region or run Smart Redact first.');
  }

  const clean = stripExtension(baseName || 'document');

  if (!flattenRedactedPages) {
    const doc = await PDFDocument.load(data, { ignoreEncryption: true });
    const pages = doc.getPages();
    for (const box of regions) {
      const page = pages[box.pageIndex];
      if (!page) continue;
      const { width, height } = page.getSize();
      const x = box.xNorm * width;
      const w = box.wNorm * width;
      const h = box.hNorm * height;
      const y = height - box.yNorm * height - h;
      page.drawRectangle({ x, y, width: w, height: h, color: rgb(0, 0, 0) });
    }
    const bytes = await doc.save();
    return {
      id: generateId('redact'),
      filename: `${clean}_redacted.pdf`,
      mimeType: 'application/pdf',
      data: bytes,
      size: bytes.byteLength,
      originalSize: data.byteLength,
      meta: `${regions.length} redaction box(es)`,
    };
  }

  // Irreversible rasterized redaction on pages that contain redactions
  const copy = new Uint8Array(data);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdf = await loadingTask.promise;
  const outDoc = await PDFDocument.create();

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context unavailable for redaction.');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;

      ctx.fillStyle = '#000000';
      for (const box of regions.filter((r) => r.pageIndex === pageNum - 1)) {
        ctx.fillRect(
          box.xNorm * canvas.width,
          box.yNorm * canvas.height,
          box.wNorm * canvas.width,
          box.hNorm * canvas.height
        );
      }

      const jpgBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
      );
      if (!jpgBlob) throw new Error('Failed to encode redacted page.');
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      const embedded = await outDoc.embedJpg(jpgBytes);
      const baseVp = page.getViewport({ scale: 1 });
      const outPage = outDoc.addPage([baseVp.width, baseVp.height]);
      outPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: baseVp.width,
        height: baseVp.height,
      });
    }
  } finally {
    await pdf.cleanup();
    await loadingTask.destroy();
  }

  const outBytes = await outDoc.save();
  return {
    id: generateId('redact'),
    filename: `${clean}_redacted.pdf`,
    mimeType: 'application/pdf',
    data: outBytes,
    size: outBytes.byteLength,
    originalSize: data.byteLength,
    meta: `${regions.length} permanent redaction(s) flattened`,
  };
}

export function computeTextLineDiff(textA: string, textB: string): DiffLine[] {
  const linesA = textA.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const linesB = textB.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const setB = new Set(linesB);
  const setA = new Set(linesA);

  const diff: DiffLine[] = [];
  for (const line of linesA) {
    if (setB.has(line)) {
      diff.push({ type: 'unchanged', text: line });
    } else {
      diff.push({ type: 'removed', text: line });
    }
  }
  for (const line of linesB) {
    if (!setA.has(line)) {
      diff.push({ type: 'added', text: line });
    }
  }
  return diff;
}

export async function extractPdfTextLinesPerPage(data: Uint8Array): Promise<string[]> {
  const copy = new Uint8Array(data);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdf = await loadingTask.promise;
  const pages: string[] = [];

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const tc = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = '';
      let lastY: number | null = null;

      for (const item of tc.items) {
        if (!('str' in item)) continue;
        const y = Math.round(item.transform[5]);
        if (lastY !== null && Math.abs(y - lastY) > 4) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = item.str;
        } else {
          currentLine += (currentLine && !currentLine.endsWith(' ') ? ' ' : '') + item.str;
        }
        lastY = y;
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
      pages.push(lines.join('\n'));
    }
  } finally {
    await pdf.cleanup();
    await loadingTask.destroy();
  }

  return pages;
}

export async function pdfToMarkdown(
  data: Uint8Array,
  baseName: string
): Promise<{ markdown: string; artifact: ProcessedArtifact }> {
  const copy = new Uint8Array(data);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdf = await loadingTask.promise;
  const sections: string[] = [];

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const tc = await page.getTextContent();

      const lines: Array<{ text: string; fontSize: number }> = [];
      let currentText = '';
      let currentSize = 12;
      let lastY: number | null = null;

      for (const item of tc.items) {
        if (!('str' in item) || !item.str) continue;
        const y = Math.round(item.transform[5]);
        const fontSize = Math.abs(item.height || item.transform[0] || 12);
        if (lastY !== null && Math.abs(y - lastY) > 4) {
          if (currentText.trim()) lines.push({ text: currentText.trim(), fontSize: currentSize });
          currentText = item.str;
          currentSize = fontSize;
        } else {
          currentText += (currentText && !currentText.endsWith(' ') ? ' ' : '') + item.str;
          currentSize = Math.max(currentSize, fontSize);
        }
        lastY = y;
      }
      if (currentText.trim()) lines.push({ text: currentText.trim(), fontSize: currentSize });

      const mdLines = lines.map((ln) => {
        if (ln.fontSize >= 18) return `# ${ln.text}`;
        if (ln.fontSize >= 14.5) return `## ${ln.text}`;
        if (/^[-•*]\s+/.test(ln.text)) return `- ${ln.text.replace(/^[-•*]\s+/, '')}`;
        return ln.text;
      });

      sections.push(`<!-- Page ${pageNum} -->\n\n${mdLines.join('\n\n')}`);
    }
  } finally {
    await pdf.cleanup();
    await loadingTask.destroy();
  }

  const markdown = sections.join('\n\n---\n\n');
  const bytes = new TextEncoder().encode(markdown);
  const clean = stripExtension(baseName || 'document');
  return {
    markdown,
    artifact: {
      id: generateId('md'),
      filename: `${clean}.md`,
      mimeType: 'text/markdown',
      data: bytes,
      size: bytes.byteLength,
      originalSize: data.byteLength,
      meta: `${sections.length} page(s) → Markdown`,
    },
  };
}

export async function cropPdfMargins(
  data: Uint8Array,
  marginsPt: { top: number; right: number; bottom: number; left: number },
  scope: 'all' | 'first',
  baseName: string
): Promise<ProcessedArtifact> {
  const doc = await PDFDocument.load(data, { ignoreEncryption: true });
  const pages = doc.getPages();
  const targets = scope === 'first' ? pages.slice(0, 1) : pages;

  for (const page of targets) {
    const { width, height } = page.getSize();
    const x = Math.max(0, marginsPt.left);
    const y = Math.max(0, marginsPt.bottom);
    const newW = Math.max(36, width - marginsPt.left - marginsPt.right);
    const newH = Math.max(36, height - marginsPt.top - marginsPt.bottom);
    page.setCropBox(x, y, newW, newH);
  }

  const outBytes = await doc.save();
  const clean = stripExtension(baseName || 'document');
  return {
    id: generateId('crop'),
    filename: `${clean}_cropped.pdf`,
    mimeType: 'application/pdf',
    data: outBytes,
    size: outBytes.byteLength,
    originalSize: data.byteLength,
    meta: `Cropped ${targets.length} page(s)`,
  };
}

export async function annotatePdfDocument(
  data: Uint8Array,
  annotations: PdfAnnotationItem[],
  baseName: string
): Promise<ProcessedArtifact> {
  if (annotations.length === 0) {
    throw new Error('Add at least one text or shape annotation before saving.');
  }

  const doc = await PDFDocument.load(data, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();

  for (const ann of annotations) {
    const page = pages[ann.pageIndex];
    if (!page) continue;
    const { width, height } = page.getSize();
    const { r, g, b } = hexToRgbTuple(ann.colorHex);

    if (ann.kind === 'text' && ann.text?.trim()) {
      const size = ann.fontSize ?? 14;
      page.drawText(ann.text.trim(), {
        x: ann.xNorm * width,
        y: Math.max(8, height - ann.yNorm * height - size),
        size,
        font,
        color: rgb(r, g, b),
        opacity: ann.opacity,
      });
    } else if (ann.kind === 'rect') {
      const w = (ann.wNorm ?? 0.2) * width;
      const h = (ann.hNorm ?? 0.08) * height;
      page.drawRectangle({
        x: ann.xNorm * width,
        y: Math.max(0, height - ann.yNorm * height - h),
        width: w,
        height: h,
        color: rgb(r, g, b),
        opacity: ann.opacity,
      });
    }
  }

  const outBytes = await doc.save();
  const clean = stripExtension(baseName || 'document');
  return {
    id: generateId('edit'),
    filename: `${clean}_edited.pdf`,
    mimeType: 'application/pdf',
    data: outBytes,
    size: outBytes.byteLength,
    originalSize: data.byteLength,
    meta: `${annotations.length} annotation(s) applied`,
  };
}
