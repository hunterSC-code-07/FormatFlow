import importlib.util
import shutil
import subprocess
from pathlib import Path
from typing import Literal

CompressionLevel = Literal["extreme", "high", "regular"]
ExoticTargetFormat = Literal["jpg", "png", "webp"]
HtmlRenderMode = Literal["pdf", "png", "jpeg"]
ViewportPreset = Literal["desktop", "tablet", "mobile"]


class WorkerBinaryMissingError(RuntimeError):
    """Raised when a required Phase 2 system binary is not installed in the runtime."""


class WorkerCommandError(RuntimeError):
    """Raised when a subprocess conversion command fails."""


def detect_capabilities() -> dict[str, bool]:
    """Inspect which Phase 2 system binaries are available in the current environment."""
    has_playwright = importlib.util.find_spec("playwright") is not None
    return {
        "libreoffice": shutil.which("soffice") is not None or shutil.which("libreoffice") is not None,
        "ghostscript": shutil.which("gs") is not None or shutil.which("gswin64c") is not None,
        "qpdf": shutil.which("qpdf") is not None,
        "mupdf": shutil.which("mutool") is not None,
        "libvips": shutil.which("vips") is not None,
        "imagemagick": shutil.which("magick") is not None or shutil.which("convert") is not None,
        "playwright": has_playwright,
    }


def _resolve_binary(*candidates: str) -> str:
    for name in candidates:
        found = shutil.which(name)
        if found:
            return found
    raise WorkerBinaryMissingError(
        f"Required CLI binary not found ({' / '.join(candidates)}). "
        "Run the FormatFlow worker via Docker (docker compose up --build) or install the binary."
    )


def run_cli_command(cmd: list[str], timeout: int = 120) -> subprocess.CompletedProcess[str]:
    """Execute a CLI conversion binary safely without shell expansion."""
    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise WorkerCommandError(f"Conversion timed out after {timeout}s.") from exc
    except OSError as exc:
        raise WorkerCommandError(f"Failed to launch worker binary: {exc}") from exc

    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "").strip()
        raise WorkerCommandError(
            f"Worker command failed (exit {proc.returncode}): {detail or 'Unknown error'}"
        )
    return proc


def compress_pdf_gs(
    input_path: Path, output_path: Path, level: CompressionLevel = "high"
) -> Path:
    gs = _resolve_binary("gs", "gswin64c", "gswin32c")
    preset_map = {
        "extreme": "/screen",
        "high": "/ebook",
        "regular": "/printer",
    }
    pdf_setting = preset_map.get(level, "/ebook")
    cmd = [
        gs,
        "-sDEVICE=pdfwrite",
        "-dCompatibilityLevel=1.4",
        f"-dPDFSETTINGS={pdf_setting}",
        "-dNOPAUSE",
        "-dQUIET",
        "-dBATCH",
        f"-sOutputFile={output_path}",
        str(input_path),
    ]
    run_cli_command(cmd)
    if not output_path.exists():
        raise WorkerCommandError("Ghostscript did not produce an output PDF.")
    return output_path


def convert_pdf_to_pdfa_gs(input_path: Path, output_path: Path) -> Path:
    gs = _resolve_binary("gs", "gswin64c", "gswin32c")
    cmd = [
        gs,
        "-dPDFA=2",
        "-dBATCH",
        "-dNOPAUSE",
        "-dQUIET",
        "-sColorConversionStrategy=RGB",
        "-sDEVICE=pdfwrite",
        "-dPDFACompatibilityPolicy=1",
        f"-sOutputFile={output_path}",
        str(input_path),
    ]
    run_cli_command(cmd)
    if not output_path.exists():
        raise WorkerCommandError("Ghostscript did not produce a PDF/A output.")
    return output_path


def repair_pdf_cli(input_path: Path, output_path: Path) -> Path:
    """Attempt PDF structural repair via MuPDF mutool clean or QPDF."""
    if shutil.which("mutool"):
        mutool = _resolve_binary("mutool")
        run_cli_command([mutool, "clean", "-d", str(input_path), str(output_path)])
    else:
        qpdf = _resolve_binary("qpdf")
        run_cli_command([qpdf, "--linearize", str(input_path), str(output_path)])

    if not output_path.exists():
        raise WorkerCommandError("PDF repair did not produce a recovered file.")
    return output_path


def unlock_pdf_qpdf(input_path: Path, output_path: Path, password: str) -> Path:
    qpdf = _resolve_binary("qpdf")
    cmd = [qpdf, f"--password={password}", "--decrypt", str(input_path), str(output_path)]
    run_cli_command(cmd)
    if not output_path.exists():
        raise WorkerCommandError("QPDF unlock failed to write output file.")
    return output_path


def protect_pdf_qpdf(
    input_path: Path,
    output_path: Path,
    user_password: str,
    owner_password: str | None = None,
) -> Path:
    if not user_password:
        raise ValueError("A non-empty password is required to protect the PDF.")
    qpdf = _resolve_binary("qpdf")
    owner = owner_password or user_password
    cmd = [
        qpdf,
        "--encrypt",
        user_password,
        owner,
        "256",
        "--",
        str(input_path),
        str(output_path),
    ]
    run_cli_command(cmd)
    if not output_path.exists():
        raise WorkerCommandError("QPDF encryption failed to write output file.")
    return output_path


def office_to_pdf_libreoffice(input_path: Path, output_dir: Path) -> Path:
    soffice = _resolve_binary("soffice", "libreoffice")
    profile_dir = output_dir / "lo_profile"
    profile_dir.mkdir(parents=True, exist_ok=True)
    profile_uri = profile_dir.resolve().as_uri()

    cmd = [
        soffice,
        f"-env:UserInstallation={profile_uri}",
        "--headless",
        "--norestore",
        "--convert-to",
        "pdf",
        "--outdir",
        str(output_dir),
        str(input_path),
    ]
    run_cli_command(cmd, timeout=180)
    expected = output_dir / f"{input_path.stem}.pdf"
    if not expected.exists():
        raise WorkerCommandError("LibreOffice did not generate a PDF output.")
    return expected


def convert_exotic_image(
    input_path: Path,
    output_path: Path,
    target_format: ExoticTargetFormat = "jpg",
    quality: int = 90,
) -> Path:
    """Convert HEIC, PSD, RAW, TIFF, etc. via libvips or ImageMagick."""
    ext = input_path.suffix.lower()
    # Prefer ImageMagick for PSD/layered formats (flattening layer 0) and libvips for fast HEIC/TIFF
    if shutil.which("magick") or shutil.which("convert"):
        magick = _resolve_binary("magick", "convert")
        source_arg = f"{input_path}[0]" if ext in {".psd", ".tif", ".tiff"} else str(input_path)
        cmd = [magick, source_arg]
        if target_format == "jpg":
            cmd.extend(["-background", "white", "-alpha", "remove", "-alpha", "off"])
        cmd.extend(["-quality", str(max(10, min(100, quality))), str(output_path)])
        run_cli_command(cmd)
    else:
        vips = _resolve_binary("vips")
        if target_format == "jpg":
            run_cli_command(
                [
                    vips,
                    "jpegsave",
                    str(input_path),
                    str(output_path),
                    "--Q",
                    str(quality),
                    "--background",
                    "255 255 255",
                ]
            )
        elif target_format == "webp":
            run_cli_command([vips, "webpsave", str(input_path), str(output_path), "--Q", str(quality)])
        else:
            run_cli_command([vips, "pngsave", str(input_path), str(output_path)])

    if not output_path.exists():
        raise WorkerCommandError("Image conversion failed to produce an output file.")
    return output_path


async def render_html_playwright(
    url: str,
    output_path: Path,
    mode: HtmlRenderMode = "pdf",
    viewport: ViewportPreset = "desktop",
    full_page: bool = True,
    pdf_format: str = "A4",
) -> Path:
    """Render a public URL to PDF, PNG, or JPEG using Headless Chromium (Playwright)."""
    try:
        from playwright.async_api import async_playwright
    except ImportError as exc:
        raise WorkerBinaryMissingError(
            "Playwright is not installed. Run inside the FormatFlow Docker worker."
        ) from exc

    vp_map = {
        "desktop": {"width": 1440, "height": 900},
        "tablet": {"width": 768, "height": 1024},
        "mobile": {"width": 390, "height": 844},
    }
    vp = vp_map.get(viewport, vp_map["desktop"])

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        try:
            page = await browser.new_page(viewport=vp)
            await page.goto(url, wait_until="networkidle", timeout=30000)
            if mode == "pdf":
                await page.pdf(
                    path=str(output_path),
                    format=pdf_format,
                    print_background=True,
                )
            else:
                await page.screenshot(
                    path=str(output_path),
                    full_page=full_page,
                    type="jpeg" if mode == "jpeg" else "png",
                    quality=90 if mode == "jpeg" else None,
                )
        finally:
            await browser.close()

    if not output_path.exists():
        raise WorkerCommandError("Playwright failed to produce rendered output.")
    return output_path
