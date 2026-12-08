import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  addPageNumbers,
  addPdfWatermark,
  extractPdfPages,
  getPdfPageCount,
  mergePdfs,
  organizePdfPages,
  removePdfPages,
  rotatePdf,
  splitPdf,
} from '../engines/pdfEngine';

async function createSamplePdf(pageCount: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    const page = doc.addPage([400, 600]);
    page.drawText(`Sample Page ${i + 1}`, { x: 40, y: 500, size: 16 });
  }
  return doc.save();
}

describe('pdfEngine', () => {
  it('merges multiple PDFs in order and preserves total page count', async () => {
    const pdfA = await createSamplePdf(2);
    const pdfB = await createSamplePdf(3);

    const merged = await mergePdfs(
      [
        { id: 'a', name: 'a.pdf', data: pdfA },
        { id: 'b', name: 'b.pdf', data: pdfB },
      ],
      'combined.pdf'
    );

    expect(merged.filename).toBe('combined.pdf');
    expect(await getPdfPageCount(merged.data)).toBe(5);
  });

  it('splits a PDF by custom page ranges', async () => {
    const pdf = await createSamplePdf(5);
    const parts = await splitPdf(pdf, {
      mode: 'ranges',
      ranges: '1-2, 4-5',
      baseName: 'report.pdf',
    });

    expect(parts).toHaveLength(2);
    expect(await getPdfPageCount(parts[0].data)).toBe(2);
    expect(await getPdfPageCount(parts[1].data)).toBe(2);
  });

  it('splits a PDF by fixed interval', async () => {
    const pdf = await createSamplePdf(5);
    const parts = await splitPdf(pdf, {
      mode: 'fixed-interval',
      interval: 2,
      baseName: 'deck.pdf',
    });

    expect(parts).toHaveLength(3);
    expect(await getPdfPageCount(parts[0].data)).toBe(2);
    expect(await getPdfPageCount(parts[1].data)).toBe(2);
    expect(await getPdfPageCount(parts[2].data)).toBe(1);
  });

  it('removes specified pages and prevents removing every page', async () => {
    const pdf = await createSamplePdf(4);
    const trimmed = await removePdfPages(pdf, [0, 2], 'trimmed.pdf');
    expect(await getPdfPageCount(trimmed.data)).toBe(2);

    await expect(removePdfPages(pdf, [0, 1, 2, 3])).rejects.toThrow(/Cannot remove all pages/);
  });

  it('extracts pages as single PDF or ZIP', async () => {
    const pdf = await createSamplePdf(4);
    const single = await extractPdfPages(pdf, [1, 3], 'contract.pdf', 'single');
    expect(single.mimeType).toBe('application/pdf');
    expect(await getPdfPageCount(single.data)).toBe(2);

    const zip = await extractPdfPages(pdf, [0, 2], 'contract.pdf', 'zip');
    expect(zip.mimeType).toBe('application/zip');
    expect(zip.filename).toBe('contract_extracted_pages.zip');
  });

  it('organizes pages with reordering and per-page rotation', async () => {
    const pdf = await createSamplePdf(3);
    const organized = await organizePdfPages(
      [{ id: 'src1', name: 'doc.pdf', data: pdf }],
      [
        { sourceFileId: 'src1', sourcePageIndex: 2, rotation: 90 },
        { sourceFileId: 'src1', sourcePageIndex: 0, rotation: 0 },
      ],
      'reordered.pdf'
    );

    const loaded = await PDFDocument.load(organized.data);
    expect(loaded.getPageCount()).toBe(2);
    expect(loaded.getPage(0).getRotation().angle).toBe(90);
    expect(loaded.getPage(1).getRotation().angle).toBe(0);
  });

  it('rotates all pages, adds page numbers, and applies watermarks cleanly', async () => {
    const pdf = await createSamplePdf(2);
    const rotated = await rotatePdf(pdf, 180, 'input.pdf');
    const rotDoc = await PDFDocument.load(rotated.data);
    expect(rotDoc.getPage(0).getRotation().angle).toBe(180);

    const numbered = await addPageNumbers(
      rotated.data,
      {
        position: 'bottom-center',
        startNumber: 1,
        fontSize: 11,
        margin: 20,
        format: 'page-of-total',
        colorHex: '#111827',
      },
      'input.pdf'
    );
    expect(await getPdfPageCount(numbered.data)).toBe(2);

    const watermarked = await addPdfWatermark(
      numbered.data,
      {
        text: 'DRAFT',
        opacity: 0.3,
        fontSize: 36,
        angle: 35,
        colorHex: '#4f46e5',
        position: 'tiled',
      },
      'input.pdf'
    );
    expect(await getPdfPageCount(watermarked.data)).toBe(2);
    expect(watermarked.size).toBeGreaterThan(pdf.byteLength);
  });
});
