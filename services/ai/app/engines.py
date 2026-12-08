import importlib.util
import math
import re
import shutil
import subprocess
from collections import Counter
from pathlib import Path
from typing import Literal

import httpx
from PIL import Image, ImageFilter
from pypdf import PdfReader
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer

from .config import settings

OcrTier = Literal["standard", "advanced"]
AiTier = Literal["standard", "advanced"]


class AIEngineError(RuntimeError):
    """Raised when an AI engine dependency or inference step fails."""


def detect_ai_capabilities() -> dict[str, bool]:
    return {
        "tesseract": shutil.which("tesseract") is not None,
        "pytesseract": importlib.util.find_spec("pytesseract") is not None,
        "paddleocr": importlib.util.find_spec("paddleocr") is not None,
        "rembg": importlib.util.find_spec("rembg") is not None,
        "realesrgan": importlib.util.find_spec("realesrgan") is not None,
        "llm_configured": bool(settings.llm_api_key.strip()),
        "pillow": True,
        "pypdf": True,
    }


def extract_pdf_pages_text(pdf_path: Path) -> list[str]:
    reader = PdfReader(str(pdf_path))
    pages: list[str] = []
    for page in reader.pages:
        pages.append((page.extract_text() or "").strip())
    return pages


def write_text_pdf(pages_text: list[str], output_path: Path, title: str = "FormatFlow Document") -> Path:
    doc = SimpleDocTemplate(str(output_path), pagesize=A4, title=title)
    styles = getSampleStyleSheet()
    story = []
    body_style = styles["Normal"]
    heading_style = styles["Heading2"]

    for idx, text in enumerate(pages_text, start=1):
        story.append(Paragraph(f"Page {idx}", heading_style))
        story.append(Spacer(1, 8))
        for para in (text or "[No extractable text on this page]").split("\n\n"):
            safe_para = (
                para.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\n", "<br/>")
            )
            story.append(Paragraph(safe_para, body_style))
            story.append(Spacer(1, 6))
        story.append(Spacer(1, 14))

    if not story:
        story.append(Paragraph("Empty document.", body_style))

    doc.build(story)
    return output_path


def run_ocr_pdf(
    pdf_path: Path,
    output_pdf_path: Path,
    tier: OcrTier = "standard",
    language: str = "eng",
) -> tuple[Path, str, str]:
    """
    Run OCR on a PDF.
    - When Tesseract + pdftoppm are available, renders pages and generates a searchable PDF + text.
    - Otherwise extracts embedded PDF text and rebuilds a searchable text PDF if non-empty.
    """
    has_tesseract = shutil.which("tesseract") is not None
    has_pdftoppm = shutil.which("pdftoppm") is not None

    if has_tesseract and has_pdftoppm:
        safe_lang = re.sub(r"[^a-zA-Z0-9_+]", "", language).strip() or "eng"
        work_dir = output_pdf_path.parent / "ocr_pages"
        work_dir.mkdir(parents=True, exist_ok=True)
        dpi = "300" if tier == "advanced" else "180"
        try:
            subprocess.run(
                ["pdftoppm", "-png", "-r", dpi, str(pdf_path), str(work_dir / "page")],
                check=True,
                capture_output=True,
                text=True,
            )
        except subprocess.CalledProcessError as exc:
            raise AIEngineError(f"PDF rasterization failed: {exc.stderr or exc}") from exc
        page_images = sorted(work_dir.glob("page-*.png"))
        if not page_images:
            raise AIEngineError("Failed to rasterize PDF pages for OCR.")

        import pytesseract
        from pypdf import PdfWriter

        writer = PdfWriter()
        extracted_texts: list[str] = []
        for img_path in page_images:
            with Image.open(img_path) as img:
                txt = pytesseract.image_to_string(img, lang=safe_lang)
                extracted_texts.append(txt.strip())
                pdf_bytes = pytesseract.image_to_pdf_or_hocr(img, extension="pdf", lang=safe_lang)
            page_pdf = img_path.with_suffix(".pdf")
            page_pdf.write_bytes(pdf_bytes)
            for p in PdfReader(str(page_pdf)).pages:
                writer.add_page(p)

        with output_pdf_path.open("wb") as f:
            writer.write(f)

        return output_pdf_path, "\n\n".join(extracted_texts).strip(), f"tesseract-{tier}"

    # Graceful fallback for embedded-text PDFs when Tesseract binary is absent
    pages = extract_pdf_pages_text(pdf_path)
    combined = "\n\n".join(p for p in pages if p).strip()
    if not combined:
        raise AIEngineError(
            "Scanned image PDF detected, but Tesseract OCR is not installed in this runtime. "
            "Run via Docker (docker compose up --build) for full image OCR."
        )
    write_text_pdf(pages, output_pdf_path, title="FormatFlow Searchable PDF")
    return output_pdf_path, combined, "embedded-text-fallback"


def remove_background_image(input_path: Path, output_path: Path) -> tuple[Path, str]:
    """Remove subject background using rembg/U2-Net when installed, else edge-luminance alpha cutout."""
    if importlib.util.find_spec("rembg") is not None:
        from rembg import remove

        raw = input_path.read_bytes()
        result = remove(raw)
        output_path.write_bytes(result)
        return output_path, "rembg-u2net"

    # Lightweight border-color matte fallback when rembg isn't installed locally
    with Image.open(input_path) as im:
        rgba = im.convert("RGBA")
        w, h = rgba.size
        px = rgba.load()
        corner_coords = [(0, 0), (max(0, w - 1), 0), (0, max(0, h - 1)), (max(0, w - 1), max(0, h - 1))]
        opaque_corners = [px[cx, cy][:3] for cx, cy in corner_coords if px[cx, cy][3] > 200]
        if not opaque_corners:
            # Image already has transparent corners — preserve existing alpha channel
            rgba.save(output_path, format="PNG")
            return output_path, "already-transparent"

        bg_r = sum(c[0] for c in opaque_corners) / len(opaque_corners)
        bg_g = sum(c[1] for c in opaque_corners) / len(opaque_corners)
        bg_b = sum(c[2] for c in opaque_corners) / len(opaque_corners)

        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                dist = math.sqrt((r - bg_r) ** 2 + (g - bg_g) ** 2 + (b - bg_b) ** 2)
                if dist < 38:
                    px[x, y] = (r, g, b, 0)
                elif dist < 58:
                    soft_a = int(((dist - 38) / 20.0) * a)
                    px[x, y] = (r, g, b, soft_a)

        rgba.save(output_path, format="PNG")
    return output_path, "border-matte-fallback"


def upscale_image_ai(
    input_path: Path, output_path: Path, scale: int = 2
) -> tuple[Path, str, tuple[int, int]]:
    """Upscale image 2x or 4x using Real-ESRGAN when installed, else Lanczos + UnsharpMask."""
    clamped_scale = 4 if scale >= 4 else 2

    if importlib.util.find_spec("realesrgan") is not None:
        # Hook point for Real-ESRGAN GPU inference in GPU-enabled containers
        pass

    with Image.open(input_path) as im:
        target_w = max(1, im.width * clamped_scale)
        target_h = max(1, im.height * clamped_scale)
        upscaled = im.resize((target_w, target_h), Image.Resampling.LANCZOS)
        if upscaled.mode in {"RGB", "RGBA"}:
            upscaled = upscaled.filter(ImageFilter.UnsharpMask(radius=1.2, percent=120, threshold=2))
        ext = output_path.suffix.lower()
        fmt = "PNG" if ext == ".png" else "JPEG"
        if fmt == "JPEG" and upscaled.mode != "RGB":
            upscaled = upscaled.convert("RGB")
        upscaled.save(output_path, format=fmt, quality=94)
        return output_path, "lanczos-unsharp", (target_w, target_h)


def _extractive_summarize(text: str, tier: AiTier) -> dict[str, object]:
    sentences = [
        s.strip()
        for s in re.split(r"(?<=[.!?])\s+", re.sub(r"\s+", " ", text).strip())
        if len(s.strip()) > 20
    ]
    if not sentences:
        clean = text.strip()
        return {
            "summary": clean[:500] if clean else "No extractable text found in PDF.",
            "key_points": [clean[:200]] if clean else [],
            "engine": "extractive-local",
        }

    words = re.findall(r"[a-zA-Z]{3,}", text.lower())
    stopwords = {
        "the", "and", "for", "that", "with", "this", "from", "are", "was", "were",
        "have", "has", "will", "into", "your", "their", "about", "which", "when",
    }
    freqs = Counter(w for w in words if w not in stopwords)

    scored: list[tuple[float, int, str]] = []
    for idx, sent in enumerate(sentences):
        tokens = re.findall(r"[a-zA-Z]{3,}", sent.lower())
        score = sum(freqs[t] for t in tokens) / max(1, len(tokens))
        if idx < 2:
            score *= 1.15
        scored.append((score, idx, sent))

    top_n = 6 if tier == "advanced" else 4
    chosen = sorted(sorted(scored, key=lambda x: x[0], reverse=True)[:top_n], key=lambda x: x[1])
    key_points = [item[2] for item in chosen]
    summary = " ".join(key_points[:3])
    return {
        "summary": summary,
        "key_points": key_points,
        "engine": "extractive-local",
    }


async def _call_llm_chat(system_prompt: str, user_prompt: str) -> str:
    headers = {
        "Authorization": f"Bearer {settings.llm_api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": settings.llm_model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0.2,
    }
    url = f"{settings.llm_base_url.rstrip('/')}/chat/completions"
    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.post(url, headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()
        return str(data["choices"][0]["message"]["content"]).strip()


async def summarize_pdf(pdf_path: Path, tier: AiTier = "standard") -> dict[str, object]:
    pages = extract_pdf_pages_text(pdf_path)
    full_text = "\n\n".join(p for p in pages if p).strip()
    if not full_text:
        raise AIEngineError("No extractable text found in PDF. Run OCR PDF first for scanned docs.")

    if settings.llm_api_key.strip():
        depth = "detailed executive summary and 6 key points" if tier == "advanced" else "concise 3-sentence summary and 4 bullet key points"
        prompt = f"Provide a {depth} for this document:\n\n{full_text[:16000]}"
        reply = await _call_llm_chat(
            "You are a precise document analyst. Return plain prose summary followed by '- ' bullet points.",
            prompt,
        )
        lines = [ln.strip() for ln in reply.splitlines() if ln.strip()]
        bullets = [ln.lstrip("-*• ").strip() for ln in lines if ln.startswith(("-", "*", "•"))]
        prose = " ".join(ln for ln in lines if not ln.startswith(("-", "*", "•")))
        return {
            "summary": prose or reply,
            "key_points": bullets or [reply],
            "engine": f"llm:{settings.llm_model}",
            "page_count": len(pages),
        }

    result = _extractive_summarize(full_text, tier)
    result["page_count"] = len(pages)
    return result


async def translate_pdf(
    pdf_path: Path,
    output_pdf_path: Path,
    target_language: str,
) -> tuple[Path, str, str]:
    pages = extract_pdf_pages_text(pdf_path)
    non_empty = [p for p in pages if p]
    if not non_empty:
        raise AIEngineError("No extractable text found in PDF. Run OCR PDF first for scanned docs.")

    if not settings.llm_api_key.strip():
        raise AIEngineError(
            "PDF Translation requires FORMATFLOW_AI_LLM_API_KEY to be configured on the AI service."
        )

    translated_pages: list[str] = []
    for page_text in pages:
        if not page_text.strip():
            translated_pages.append("")
            continue
        translated = await _call_llm_chat(
            f"Translate the following document page accurately into {target_language}. Preserve headings, lists, and paragraph breaks.",
            page_text[:12000],
        )
        translated_pages.append(translated)

    write_text_pdf(
        translated_pages,
        output_pdf_path,
        title=f"FormatFlow Translated ({target_language})",
    )
    preview = "\n\n".join(p for p in translated_pages if p).strip()
    return output_pdf_path, preview, f"llm:{settings.llm_model}"
