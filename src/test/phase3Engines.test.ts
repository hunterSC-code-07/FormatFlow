import { afterEach, describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  annotatePdfDocument,
  computeTextLineDiff,
  cropPdfMargins,
  fillAndBuildPdfForm,
  inspectPdfFormFields,
  signPdfDocument,
} from '../engines/pdfAdvancedEngine';
import { encodeGif89aFromFrames } from '../engines/gifEncoder';
import {
  fetchAiHealth,
  getAiBaseUrl,
  runSummarizePdfAi,
  setAiBaseUrl,
} from '../services/aiClient';

// Valid 1x1 transparent PNG
const TINY_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

async function createBlankPdf(pages = 1): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    doc.addPage([595, 842]);
  }
  return doc.save();
}

describe('Phase 3 pdfAdvancedEngine', () => {
  it('builds, inspects, fills, and flattens interactive PDF forms', async () => {
    const basePdf = await createBlankPdf(1);

    const built = await fillAndBuildPdfForm(
      basePdf,
      { full_name: 'Ada Lovelace', agreed: true, role: 'Admin' },
      [
        {
          id: '1',
          name: 'full_name',
          kind: 'text',
          pageIndex: 0,
          x: 50,
          y: 700,
          width: 200,
          height: 24,
        },
        {
          id: '2',
          name: 'agreed',
          kind: 'checkbox',
          pageIndex: 0,
          x: 50,
          y: 660,
          width: 18,
          height: 18,
        },
        {
          id: '3',
          name: 'role',
          kind: 'dropdown',
          pageIndex: 0,
          x: 50,
          y: 610,
          width: 160,
          height: 24,
          options: ['Admin', 'Viewer'],
        },
      ],
      false,
      'intake.pdf'
    );

    const inspected = await inspectPdfFormFields(built.data);
    expect(inspected).toHaveLength(3);
    expect(inspected.find((f) => f.name === 'full_name')?.value).toBe('Ada Lovelace');
    expect(inspected.find((f) => f.name === 'agreed')?.value).toBe(true);
    expect(inspected.find((f) => f.name === 'role')?.value).toBe('Admin');

    const flattened = await fillAndBuildPdfForm(built.data, {}, [], true, 'intake.pdf');
    const afterFlatten = await inspectPdfFormFields(flattened.data);
    expect(afterFlatten).toHaveLength(0);
  });

  it('signs PDF with AES certificate page and SHA-256 audit JSON', async () => {
    const basePdf = await createBlankPdf(1);
    const { signedPdf, auditJson } = await signPdfDocument(
      basePdf,
      {
        signaturePngBytes: TINY_PNG,
        signerName: 'Grace Hopper',
        signerEmail: 'grace@example.com',
        level: 'AES',
        pageIndex: 0,
        xPercent: 50,
        yPercent: 75,
        widthPt: 140,
        includeAuditTrailPage: true,
      },
      'nda.pdf'
    );

    const loaded = await PDFDocument.load(signedPdf.data);
    expect(loaded.getPageCount()).toBe(2); // 1 original + 1 AES certificate page

    const audit = JSON.parse(new TextDecoder().decode(auditJson.data));
    expect(audit.level).toBe('AES');
    expect(audit.signerName).toBe('Grace Hopper');
    expect(audit.sourceSha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it('crops PDF margins and applies text/rectangle annotations', async () => {
    const basePdf = await createBlankPdf(2);
    const cropped = await cropPdfMargins(
      basePdf,
      { top: 20, right: 20, bottom: 20, left: 20 },
      'all',
      'doc.pdf'
    );
    const loaded = await PDFDocument.load(cropped.data);
    const cropBox = loaded.getPage(0).getCropBox();
    expect(cropBox.width).toBe(555);
    expect(cropBox.height).toBe(802);

    const annotated = await annotatePdfDocument(
      cropped.data,
      [
        {
          id: 'a1',
          kind: 'text',
          pageIndex: 0,
          xNorm: 0.1,
          yNorm: 0.1,
          text: 'Reviewed',
          colorHex: '#4f46e5',
          opacity: 1,
        },
        {
          id: 'a2',
          kind: 'rect',
          pageIndex: 1,
          xNorm: 0.2,
          yNorm: 0.3,
          wNorm: 0.3,
          hNorm: 0.05,
          colorHex: '#facc15',
          opacity: 0.4,
        },
      ],
      'doc.pdf'
    );
    expect(annotated.size).toBeGreaterThan(cropped.size);
  });

  it('computes line-by-line text diffs', () => {
    const diff = computeTextLineDiff('Line 1\nOld Line\nLine 3', 'Line 1\nNew Line\nLine 3');
    expect(diff).toContainEqual({ type: 'unchanged', text: 'Line 1' });
    expect(diff).toContainEqual({ type: 'removed', text: 'Old Line' });
    expect(diff).toContainEqual({ type: 'added', text: 'New Line' });
  });
});

describe('Phase 3 gifEncoder & aiClient', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('encodes multi-frame RGBA buffers into a valid GIF89a binary', () => {
    const frame1 = new Uint8ClampedArray(4 * 4 * 4).fill(255);
    const frame2 = new Uint8ClampedArray(4 * 4 * 4);
    for (let i = 0; i < frame2.length; i += 4) {
      frame2[i] = 40;
      frame2[i + 1] = 120;
      frame2[i + 2] = 220;
      frame2[i + 3] = 255;
    }

    const gif = encodeGif89aFromFrames(4, 4, [frame1, frame2], 300, true);
    const header = String.fromCharCode(...gif.slice(0, 6));
    expect(header).toBe('GIF89a');
    expect(gif[gif.length - 1]).toBe(0x3b);
  });

  it('persists AI service URL and handles health + summarize requests', async () => {
    expect(getAiBaseUrl()).toBe('http://localhost:8001');
    setAiBaseUrl('http://127.0.0.1:8002///');
    expect(getAiBaseUrl()).toBe('http://127.0.0.1:8002');

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 'ok', ttl_seconds: 5400, capabilities: { pillow: true } }), {
          status: 200,
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ summary: 'Concise summary', key_points: ['Point A'], engine: 'extractive-local' }),
          { status: 200 }
        )
      );

    const health = await fetchAiHealth('http://127.0.0.1:8002');
    expect(health.online).toBe(true);

    const file = new File([new Uint8Array([37, 80, 68, 70])], 'doc.pdf', { type: 'application/pdf' });
    const summary = await runSummarizePdfAi(file, 'standard', 'http://127.0.0.1:8002');
    expect(summary.summary).toBe('Concise summary');
    expect(summary.key_points).toEqual(['Point A']);
  });
});
