FROM python:3.11-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DEBIAN_FRONTEND=noninteractive

# Install battle-tested CLI engines:
# - LibreOffice (Office -> PDF)
# - Ghostscript, QPDF, MuPDF tools (Compress PDF, PDF/A, Repair, Encrypt/Decrypt)
# - ImageMagick + libvips + libheif (HEIC, PSD, RAW, TIFF)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice-writer \
    libreoffice-calc \
    libreoffice-impress \
    ghostscript \
    qpdf \
    mupdf-tools \
    imagemagick \
    libvips-tools \
    libheif1 \
    fonts-dejavu-core \
    fonts-liberation \
    ca-certificates \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Allow ImageMagick to process PDF/PSD/TIFF safely within memory limits
RUN if [ -f /etc/ImageMagick-6/policy.xml ]; then \
      sed -i 's/rights="none" pattern="PSD"/rights="read|write" pattern="PSD"/' /etc/ImageMagick-6/policy.xml; \
    fi

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Install Playwright Chromium for HTML -> PDF / Image rendering
RUN playwright install chromium --with-deps

COPY app ./app

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
