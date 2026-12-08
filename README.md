# FormatFlow

**FormatFlow** is a unified, local-first document and image processing platform combining PDF tools, image tools, and chained custom workflows in one React + TypeScript application.

## Phase 1 MVP (Implemented — 100% Browser-Local)

All Phase 1 tools run directly in your browser using `pdf-lib`, `pdfjs-dist`, `jszip`, and the HTML5 Canvas API — zero server uploads required.

### PDF Tools
- **Merge PDF** (`/merge-pdf`): Combine multiple PDFs with drag/button reordering and A–Z / Z–A sorting.
- **Split PDF** (`/split-pdf`): Split by custom page ranges, extract all pages, or split by fixed page interval.
- **Remove Pages** (`/remove-pages`): Visual page thumbnail grid to mark and remove pages.
- **Extract Pages** (`/extract-pages`): Select pages via thumbnails and export as a single PDF or `.zip`.
- **Organize PDF** (`/organize-pdf`): Reorder, rotate, or delete individual pages across one or more PDFs.
- **Rotate PDF** (`/rotate-pdf`): Batch-rotate PDFs by 90°, 180°, or 270°.
- **Add Page Numbers** (`/add-page-numbers`): Stamp customizable page numbers with placement, start index, and color.
- **Add Watermark (PDF)** (`/watermark-pdf`): Centered or tiled text watermarks with opacity, angle, and color controls.
- **Image to PDF** (`/jpg-to-pdf`): Convert JPG, PNG, and WEBP images into A4, Letter, or Fit-to-Image PDFs.
- **PDF to JPG** (`/pdf-to-jpg`): Render PDF pages to JPG or PNG at configurable DPI scale.

### Image Tools
- **Compress Image** (`/compress-image`): Quality, max-dimension, and format optimization for JPG, PNG, and WEBP.
- **Resize Image** (`/resize-image`): Exact pixel dimensions or percentage presets (`25%`, `50%`, `75%`) with aspect-ratio lock and "do not enlarge".
- **Crop Image** (`/crop-image`): Interactive crop preview with aspect presets (`1:1`, `3:2`, `4:3`, `5:4`, `4:5`, `3:4`, `2:3`) and pixel coords.
- **Rotate Image** (`/rotate-image`): Bulk rotate/flip with `All`, `Landscape Only`, and `Portrait Only` orientation filters.
- **Watermark Image** (`/watermark-image`): 9-grid text watermark placement with opacity and color.
- **Blur Face & Regions** (`/blur-face`): Interactive drag-box privacy blur for faces, license plates, or sensitive areas.
- **Convert to JPG** (`/convert-to-jpg`): Bulk convert PNG, WEBP, SVG, GIF, and BMP to JPG.
- **Convert from JPG** (`/convert-from-jpg`): Batch convert JPG to PNG or WEBP.

### Custom Workflows
- **Workflow Builder** (`/workflows`): Chain compatible image and PDF operations (e.g., *Resize → Watermark → Compress* or *Images → A4 PDF → Page Numbers → Watermark*), load presets, save custom workflows to `localStorage`, and run pipelines locally.

## Development Commands

```bash
npm install
npm run dev        # Start Vite dev server
npm run typecheck  # Run TypeScript compiler check
npm test           # Run Vitest unit & UI tests
npm run build      # Build production bundle to dist/
```

## Roadmap (Phases 2–4)
See `formatflow_project_brief.md` for the full hybrid architecture specification:
- **Phase 2:** Dockerized CLI workers (LibreOffice, Ghostscript/QPDF, Headless Chromium, libvips).
- **Phase 3:** Python FastAPI AI microservice (OCR, `rembg` background removal, Real-ESRGAN upscaling, AI Summarizer & Translate, SES/AES e-Signatures).
- **Phase 4:** Tauri desktop & mobile packaging + Developer API.
