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

## Phase 2 (Dockerized CLI Worker & Cloud Integrations)

### Dockerized Worker (`services/worker/`)
FastAPI service wrapping headless CLI engines with automatic 90-minute TTL cleanup and manual instant deletion (`DELETE /api/v1/jobs/{job_id}`):
- **LibreOffice (Headless):** Word (`DOC`/`DOCX`), PowerPoint (`PPT`/`PPTX`), and Excel (`XLS`/`XLSX`) to PDF (`/api/v1/convert/office-to-pdf`).
- **Ghostscript:** Deep PDF compression (`extreme` / `high` / `regular`) and ISO PDF/A-2 conversion (`/api/v1/pdf/compress`, `/api/v1/pdf/pdfa`).
- **QPDF / MuPDF:** PDF repair, unlock, and 256-bit AES encryption (`/api/v1/pdf/repair`, `/api/v1/pdf/unlock`, `/api/v1/pdf/protect`).
- **Headless Chromium (Playwright):** Live URL to PDF or full-page PNG/JPG with SSRF protection (`/api/v1/convert/html-to-pdf`, `/api/v1/convert/html-to-image`).
- **ImageMagick / libvips:** Exotic image conversion for `HEIC`, `PSD`, `TIFF`, and `RAW` (`/api/v1/image/convert-exotic`).

Start the worker container:
```bash
docker compose up --build
```

### Cloud Storage Integration
Import and export files with **Google Drive** and **Dropbox** via the in-app Cloud Settings modal or `.env` variables:
- `VITE_WORKER_API_URL` (default `http://localhost:8000`)
- `VITE_GOOGLE_CLIENT_ID` & `VITE_GOOGLE_API_KEY`
- `VITE_DROPBOX_APP_KEY`

## Development Commands

```bash
# Frontend
npm install
npm run dev        # Start Vite dev server
npm run typecheck  # Run TypeScript compiler check
npm test           # Run Vitest unit & UI tests
npm run build      # Build production bundle to dist/

# Phase 2 Worker (Python)
cd services/worker
python -m pytest -v

# Phase 3 AI Microservice (Python)
cd services/ai
python -m pytest -v
```

## Phase 3 (AI Microservice & Advanced Document Features)

### FastAPI AI Microservice (`services/ai/`, port `8001`)
- **OCR PDF** (`/api/v1/ai/ocr-pdf`): Standard & Advanced OCR tiers via Tesseract + Poppler (with embedded-text fallback when Tesseract isn't installed).
- **AI Summarizer** (`/api/v1/ai/summarize-pdf`): Generates executive summaries & key points via configured OpenAI-compatible LLM (`FORMATFLOW_AI_LLM_API_KEY`) or local extractive scorer.
- **Translate PDF** (`/api/v1/ai/translate-pdf`): LLM-powered document translation preserving headings and paragraph breaks.
- **Remove Background** (`/api/v1/ai/remove-background`): `rembg` / U²-Net cutout (with border-matte fallback).
- **Upscale Image** (`/api/v1/ai/upscale-image`): 2x / 4x image super-resolution.

### Advanced Browser-Local Tools
- **PDF Forms** (`/pdf-forms`), **Sign PDF SES/AES** (`/sign-pdf`), **Redact PDF / Smart Redact** (`/redact-pdf`), **Compare PDF** (`/compare-pdf`), **PDF to Markdown** (`/pdf-to-markdown`), **Edit PDF** (`/edit-pdf`), **Crop PDF** (`/crop-pdf`), **Animated GIF Maker** (`/animated-gif`), and **Photo & Meme Studio** (`/meme-generator`).

## Roadmap (Phase 4)
See `formatflow_project_brief.md` for the full hybrid architecture specification:
- **Phase 4:** Tauri desktop & mobile packaging, Team/Enterprise presets & SSO, and the public FormatFlow Developer API.
