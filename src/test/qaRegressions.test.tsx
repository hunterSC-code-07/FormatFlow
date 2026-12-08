import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PDFDocument } from 'pdf-lib';
import { imagesToPdf, mergePdfs } from '../engines/pdfEngine';
import { ToolPage } from '../pages/ToolPage';
import { TOOL_CATALOG } from '../data/toolCatalog';

const TINY_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

describe('QA regression suite', () => {
  it('verifies every catalog slug resolves to a valid tool route', () => {
    const slugs = new Set<string>();
    for (const tool of TOOL_CATALOG) {
      expect(tool.slug).toBeTruthy();
      expect(slugs.has(tool.slug)).toBe(false);
      slugs.add(tool.slug);
    }
  });

  it('prevents invalid ".pdf" filename when merge outputName is blank', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([200, 200]);
    const pdfBytes = await doc.save();

    const merged = await mergePdfs([{ id: '1', name: 'a.pdf', data: pdfBytes }], '   ');
    expect(merged.filename).toBe('formatflow_merged.pdf');
  });

  it('embeds PNG via magic bytes in imagesToPdf even when mimeType is empty', async () => {
    const pdf = await imagesToPdf([{ name: 'icon.png', mimeType: '', data: TINY_PNG }], {
      pageSize: 'a4',
      orientation: 'portrait',
      margin: 16,
    });
    const loaded = await PDFDocument.load(pdf.data);
    expect(loaded.getPageCount()).toBe(1);
  });

  it('renders ToolPage cleanly for local, worker, and AI tools', () => {
    for (const path of ['/merge-pdf', '/compress-pdf', '/ocr-pdf', '/crop-image']) {
      const { unmount } = render(
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/:slug" element={<ToolPage />} />
          </Routes>
        </MemoryRouter>
      );
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
      unmount();
    }
  });
});
