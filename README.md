# FormatFlow

**FormatFlow** is a unified document, image, and workflow processing studio. It runs core PDF, image, signature, redaction, and automation tools directly inside the browser sandbox with zero uploads, and pairs with containerized CLI, AI, and API gateway services for heavy conversions, OCR, LLM workflows, and enterprise integrations.

---

## Capabilities

### PDF Tools

- **Organize & Edit**
  - **Merge PDF** (`/merge-pdf`) — Combine multiple PDFs with drag/button reordering and A–Z / Z–A queue sorting.
  - **Split PDF** (`/split-pdf`) — Split by custom page ranges, extract every page, or split at fixed intervals.
  - **Remove Pages** (`/remove-pages`) & **Extract Pages** (`/extract-pages`) — Visual page thumbnail selector with single PDF or `.zip` export.
  - **Organize PDF** (`/organize-pdf`) — Reorder, rotate individual pages, or delete pages across one or more PDFs.
  - **Rotate PDF** (`/rotate-pdf`), **Crop PDF** (`/crop-pdf`), **Edit PDF** (`/edit-pdf`), **Add Page Numbers** (`/add-page-numbers`), & **Add Watermark** (`/watermark-pdf`).
  - **Scan to PDF** (`/scan-to-pdf`) — Capture document scans via mobile/webcam with contrast enhancement into an A4 PDF.
- **Optimize & Repair**
  - **Compress PDF** (`/compress-pdf`) — Deep stream & image compression (`extreme`, `high`, `regular`) via Ghostscript.
  - **Repair PDF** (`/repair-pdf`) — Recover damaged XREF tables and streams via MuPDF / QPDF.
  - **OCR PDF** (`/ocr-pdf`) — Standard & Advanced OCR tiers to build searchable PDFs and extract text.
- **Convert**
  - **To PDF:** Image to PDF (`/jpg-to-pdf`), Word to PDF (`/word-to-pdf`), PowerPoint to PDF (`/powerpoint-to-pdf`), Excel to PDF (`/excel-to-pdf`), and HTML URL to PDF (`/html-to-pdf`).
  - **From PDF:** PDF to JPG/PNG (`/pdf-to-jpg`), PDF to PDF/A-2 (`/pdf-to-pdfa`), and PDF to Markdown (`/pdf-to-markdown`).
- **Forms, Security & Signatures**
  - **PDF Forms** (`/pdf-forms`) — Auto-detect & fill AcroForm fields, append new fillable fields, and optionally flatten.
  - **Sign PDF** (`/sign-pdf`) — Draw or type electronic signatures (`SES` / `AES`) with SHA-256 certificate pages and JSON audit trails.
  - **Redact PDF** (`/redact-pdf`) — Manual blackout regions plus **Smart Redact** auto-detection for emails, phone numbers, SSNs, cards, IPs, and custom keywords with irreversible rasterization.
  - **Compare PDF** (`/compare-pdf`) — Side-by-side page rendering and line-by-line text diff viewer.
  - **Unlock PDF** (`/unlock-pdf`) & **Protect PDF** (`/protect-pdf`) — Decrypt or apply 256-bit AES encryption via QPDF.
- **Document AI**
  - **AI Summarizer** (`/ai-summarizer`) — Executive summaries and key bullet points (OpenAI-compatible LLM or local extractive scoring).
  - **Translate PDF** (`/translate-pdf`) — Full-document translation into target languages while preserving structure.

### Image Tools

- **Optimize & AI**
  - **Compress Image** (`/compress-image`) — Auto-smallest format selector, 8-bit median-cut indexed PNG quantization, adaptive lossy quality, and non-inflation protection.
  - **Remove Background** (`/remove-background`) — Subject segmentation (`rembg` / U²-Net) with transparent PNG output.
  - **Upscale Image** (`/upscale-image`) — 2x / 4x super-resolution enhancement.
- **Edit & Create**
  - **Resize Image** (`/resize-image`) — Exact pixels or percentage presets (`25%`, `50%`, `75%`) with aspect-ratio lock and "do not enlarge".
  - **Crop Image** (`/crop-image`) — Interactive drag selection, standard aspect ratios (`1:1`, `3:2`, `4:3`, `5:4`, `4:5`, `3:4`, `2:3`), and pixel inputs.
  - **Rotate Image** (`/rotate-image`) — Bulk rotate/flip with `All`, `Landscape Only`, and `Portrait Only` orientation filters.
  - **Watermark Image** (`/watermark-image`) — 9-grid text watermark placement with opacity and color controls.
  - **Blur Face & Regions** (`/blur-face`) — Draw privacy blur rectangles over faces, license plates, or sensitive areas.
  - **Photo & Meme Studio** (`/meme-generator`) — Captions, borders, brightness, contrast, saturation, grayscale, and sepia filters.
- **Convert**
  - **Convert to JPG** (`/convert-to-jpg`) — Bulk convert PNG, WEBP, SVG, GIF, and BMP to JPG.
  - **Convert from JPG** (`/convert-from-jpg`) — Batch convert to PNG or WEBP.
  - **Animated GIF Maker** (`/animated-gif`) — Pure-TypeScript GIF89a encoder combining multiple images with frame delay and loop controls.
  - **HEIC / PSD / RAW / TIFF Converter** (`/exotic-to-jpg`) — Convert exotic formats via ImageMagick / libvips.
  - **HTML to Image** (`/html-to-image`) — Capture full-page PNG/JPG renders of public URLs via Headless Chromium.

### Automation, Cloud & Enterprise

- **Pipeline Builder** (`/workflows`) — Chain compatible image and PDF steps (e.g., *Images → A4 PDF → Page Numbers → Watermark*, or *Resize → Watermark → Compress*) with built-in templates and `localStorage` persistence.
- **Command Palette (`Ctrl+K`)** — Instant keyboard navigation across all tools by name, category, or file extension.
- **Cloud Storage** — Direct import and export via **Google Drive** and **Dropbox** configurable in-app or via `.env`.
- **Developer API (`/developer-api`)** — Scoped `ff_live_...` API keys (SHA-256 hashed), sliding-window rate limiting, usage counters, and REST endpoints (`/v1/pdf/compress`, `/v1/convert/office-to-pdf`, `/v1/convert/html-to-pdf`, `/v1/ai/ocr-pdf`, `/v1/ai/summarize-pdf`).
- **Enterprise Console (`/enterprise`)** — Team member roles, shared corporate watermark/resize/page-number defaults, regional processing policy, and OIDC SSO (`S256` PKCE).
- **Privacy Controls** — Browser tools run entirely offline; server-side Worker and AI artifacts auto-expire (90-minute TTL) and support manual instant deletion (`Purge`).
- **Cross-Platform Shell (`src-tauri/`)** — Tauri v2 configuration for packaging as a native Windows, macOS, Linux, iOS, or Android app.

---

## Architecture

| Component | Path | Default Port | Role |
| :--- | :--- | :--- | :--- |
| **Web Studio** | `src/` | `5173` | React + TypeScript + Vite UI, client-side PDF/Image/GIF/Workflow engines |
| **CLI Worker** | `services/worker/` | `8000` | FastAPI wrapper for LibreOffice, Ghostscript, QPDF, MuPDF, ImageMagick/libvips, Playwright |
| **AI Service** | `services/ai/` | `8001` | FastAPI service for Tesseract OCR, `rembg`, upscaling, summarization, translation |
| **API & Enterprise Gateway** | `services/gateway/` | `8080` | Public `/v1/*` API auth, rate limiting, SQLite team/presets/SSO store |
| **Native Shell** | `src-tauri/` | — | Tauri v2 desktop & mobile wrapper with native filesystem commands |

---

## Quick Start

### Frontend (Web Studio)

```bash
npm install
npm run dev              # Local browser: http://localhost:5173
npm run dev -- --host    # Expose on local Wi-Fi for phones/tablets
npm run build            # Production build in dist/
```

### Backend Services (Docker)

```bash
docker compose up --build
```

Starts `worker` (`:8000`), `ai` (`:8001`), and `gateway` (`:8080`).

### Environment Variables (Optional)

- `VITE_WORKER_API_URL` (default `http://localhost:8000`)
- `VITE_AI_API_URL` (default `http://localhost:8001`)
- `VITE_GATEWAY_API_URL` (default `http://localhost:8080`)
- `VITE_GOOGLE_CLIENT_ID` & `VITE_GOOGLE_API_KEY` (Google Drive Picker)
- `VITE_DROPBOX_APP_KEY` (Dropbox Drop-ins)
- `FORMATFLOW_AI_LLM_API_KEY`, `FORMATFLOW_AI_LLM_BASE_URL`, `FORMATFLOW_AI_LLM_MODEL` (AI Summarizer & Translate PDF)

### Verification & Tests

```bash
npm run typecheck
npm test

# Python service tests
python -m pytest -c services/worker/pytest.ini services/worker/tests -v
python -m pytest -c services/ai/pytest.ini services/ai/tests -v
python -m pytest -c services/gateway/pytest.ini services/gateway/tests -v
```
