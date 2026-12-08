# FormatFlow — Project Brief & Agent Context

## 1. Project Overview
**FormatFlow** is a unified, all-in-one document and image processing platform that combines the complete feature sets of **iLovePDF** and **iLoveIMG** into a single cohesive web, desktop, and mobile ecosystem. The name *FormatFlow* emphasizes seamless format conversions, bulk processing, and chained custom workflows.

> **Instructions for the Receiving Agent:** Use this document as the foundational specification for **FormatFlow**. All feature requirements, architectural decisions, and technology choices below were agreed upon during the initial planning session.

---

## 2. Core Feature Requirements

### A. PDF Tools (iLovePDF Parity)

#### 1. Organize PDF
* **Merge PDF:** Combine multiple PDFs (including password-protected ones) into a single file in any order.
* **Split PDF:** Separate pages into independent PDF files by ranges, extracting all pages, or using **Smart Split**.
* **Remove Pages:** Delete specific pages from one or multiple PDFs via a thumbnail view.
* **Extract Pages:** Pull specific pages out and save as a single new PDF or a `.zip` of individual files.
* **Organize PDF:** Drag-and-drop page thumbnails to reorder, add, or delete pages.
* **Scan to PDF:** Capture physical document scans via mobile and send them directly to the browser as a PDF.

#### 2. Optimize PDF
* **Compress PDF:** Reduce file size while preserving quality (extreme, high, or regular compression).
* **Repair PDF:** Fix damaged or corrupted PDF files and recover data.
* **OCR PDF:** Convert scanned, image-based PDFs into searchable and selectable text (Standard and Advanced OCR tiers).

#### 3. Convert to PDF
* **JPG / Image to PDF:** Convert images to PDFs with adjustable orientation and margins.
* **Word to PDF:** Convert DOC and DOCX files.
* **PowerPoint to PDF:** Convert PPT and PPTX slideshows.
* **Excel to PDF:** Convert spreadsheets into readable PDFs.
* **HTML to PDF:** Convert live webpages into PDFs via URL.

#### 4. Convert from PDF
* **PDF to JPG:** Convert each page to JPG or extract all embedded images.
* **PDF to Word:** Convert to editable DOC/DOCX (with OCR option).
* **PDF to PowerPoint:** Convert to editable PPT/PPTX (with OCR option).
* **PDF to Excel:** Extract tabular data into Excel spreadsheets (with OCR option).
* **PDF to PDF/A:** Convert to ISO-standardized PDF/A for long-term archiving.
* **PDF to Markdown:** Convert PDFs into Markdown while preserving headings, tables, lists, and links (optimized for notes, docs, and LLMs).

#### 5. Edit PDF
* **Edit PDF:** Add text, images, shapes, or freehand annotations with font, size, and color controls.
* **PDF Forms:** Auto-detect form fields, fill existing forms, or build interactive fillable PDFs (text fields, checkboxes, multiple-choice, lists).
* **Rotate PDF:** Change orientation of one or multiple PDFs at once.
* **Add Page Numbers:** Insert customizable page numbers (position, dimensions, typography).
* **Add Watermark:** Stamp text or image watermarks with typography, transparency, and placement controls.
* **Crop PDF:** Trim margins or select specific areas on a single page or across the entire document.

#### 6. Security & Signatures
* **Unlock PDF:** Remove password restrictions.
* **Protect PDF:** Encrypt PDFs with a password.
* **Sign PDF (e-Signatures):** Self-sign or request electronic signatures. Support Simple Electronic Signatures (SES), legally binding Advanced Electronic Signatures (AES), audit trails, signed document custody, templates, notifications/reminders, and custom branding.
* **Redact PDF:** Permanently black out and remove sensitive text/graphics (including **Smart Redact**).
* **Compare PDF:** Side-by-side comparison to automatically highlight text and visual differences.

#### 7. AI-Powered PDF Tools
* **AI Summarizer:** Generate concise summaries and key points from long documents (Standard and Advanced AI tiers).
* **Translate PDF:** Translate entire PDFs using AI while preserving original fonts, layouts, and formatting.

---

### B. Image Tools (iLoveIMG Parity)

#### 1. Optimize & AI Tools
* **Compress Image:** Reduce file size of JPG, PNG, SVG, and GIF files while preserving quality.
* **Upscale Image:** Enlarge JPG and PNG images to higher resolutions without losing clarity.
* **Remove Background:** Automatically detect subjects and cut out image backgrounds.

#### 2. Edit & Create
* **Resize Image:** Bulk resize JPG, PNG, SVG, and GIF by exact pixels or percentage (25%, 50%, 75% smaller), with aspect ratio locking and "do not enlarge" options.
* **Crop Image:** Visual editor or exact pixel coordinates; batch cropping with standard aspect ratios (`3:2`, `4:3`, `5:4`, `1:1`, `4:5`, `3:4`, `2:3`).
* **Rotate Image:** Bulk rotate JPG, PNG, or GIF with filters for landscape-only or portrait-only images.
* **Photo Editor:** Add text, visual effects, frames, and stickers.
* **Watermark Image:** Stamp custom text or image watermarks with typography, transparency, and placement controls.
* **Meme Generator:** Add captions to built-in templates or custom uploads.
* **Blur Face:** Automatically or manually blur faces, license plates, or private objects.

#### 3. Convert Images
* **Convert to JPG:** Bulk-convert PNG, GIF, TIF, PSD, SVG, WEBP, HEIC, and RAW into JPG.
* **Convert from JPG:** Convert JPG to PNG or GIF, including multi-JPG **animated GIF** creation (with frame duration and looping controls).
* **HTML to Image:** Convert live webpage URLs into JPG or SVG images.

---

### C. Platform, Workflow & Ecosystem Features
* **Custom Workflows:** Chain multiple PDF and image tools into reusable automated sequences (e.g., *Convert to PDF → Merge → Compress → Watermark*).
* **Batch Processing & Sorting:** Multi-file uploads with drag-and-drop reordering and A–Z / Z–A sorting.
* **Cloud Storage Integration:** Direct import/export with Google Drive and Dropbox.
* **Cross-Platform Access:** Web App, Desktop App (Windows/macOS/Linux for offline/heavy processing), and Mobile App (iOS/Android with built-in document scanner).
* **Team & Enterprise Controls:** Team management, shared default presets (corporate watermarks, standard dimensions, page numbering), Single Sign-On (SSO), and regional processing.
* **Security & Privacy:** HTTPS encryption, local-first WASM processing where possible, and automatic server file deletion within 1–2 hours (plus manual instant delete).
* **Developer API:** Public API for integrating FormatFlow's processing tools into external applications.

---

## 3. Recommended Hybrid Tech Stack

No single language is optimal for every tool in FormatFlow. The agreed-upon architecture uses a **hybrid stack**:

| Layer | Technology | Role & Justification |
| :--- | :--- | :--- |
| **Frontend (UI)** | **React + TypeScript** (Next.js or Vite) | Interactive canvas editors, drag-and-drop batch queues, thumbnail reordering, SEO-friendly tool pages (`/merge-pdf`, `/compress-image`), and strict type safety for file buffers. |
| **Core Processing** | **Rust** (WebAssembly + Native) | Compiles to **WASM** inside Web Workers for local, zero-upload browser processing (`image`, `lopdf`, `printpdf`). Reduces server costs and enhances privacy. Runs natively on the server for massive batch jobs. |
| **AI & Heavy Docs** | **Python (FastAPI)** | Microservice for GPU/AI workloads: background removal (`rembg`/U²-Net), upscaling (Real-ESRGAN), OCR (Tesseract/PaddleOCR), and LLM integration for summarization and translation. |
| **System Binaries** | **Dockerized CLI Tools** | Battle-tested C/C++ engines wrapped in containers: **LibreOffice (Headless)** for Office-to-PDF; **Ghostscript / QPDF / MuPDF** for deep compression, PDF/A, repair, and encryption; **Headless Chromium (Playwright)** for HTML-to-PDF/Image; **ImageMagick / libvips** for exotic formats (HEIC, PSD, RAW, TIFF). |
| **Desktop & Mobile** | **Tauri** | Reuses the exact React + TypeScript frontend while running the Rust core natively across Windows, macOS, Linux, iOS, and Android with small install sizes and direct offline filesystem access. |

---

## 4. Suggested Implementation Roadmap

1. **Phase 1 — MVP (Client-Side First):**
   * Scaffold the **React + TypeScript** web app.
   * Implement core PDF and image tools locally in the browser using **Rust WASM** (or `pdf-lib` / Canvas API as an initial bridge): Merge, Split, Rotate, Organize, Compress Image, Resize, Crop, and basic format conversions.
2. **Phase 2 — Backend & Heavy Conversions:**
   * Set up Dockerized worker services wrapping **LibreOffice**, **Ghostscript/QPDF**, **Headless Chromium**, and **libvips** for Office conversions, HTML rendering, PDF/A, and RAW/HEIC/PSD support.
   * Add cloud storage integrations (Google Drive, Dropbox) and Custom Workflows.
3. **Phase 3 — AI & Advanced Document Features:**
   * Deploy the **Python (FastAPI)** microservice for OCR, Background Removal, Image Upscaling, AI Summarization, and PDF Translation.
   * Build interactive PDF Forms, e-Signatures (SES/AES), and Smart Redaction.
4. **Phase 4 — Ecosystem & Scale:**
   * Package the app for Desktop and Mobile using **Tauri**.
   * Launch Team/Enterprise presets, SSO, and the public FormatFlow Developer API.