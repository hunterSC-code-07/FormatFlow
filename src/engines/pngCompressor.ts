// Pure TypeScript 8-bit indexed PNG quantizer & encoder for true client-side PNG compression

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return chunk;
}

async function deflateZlib(raw: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined') {
    throw new Error('CompressionStream is unavailable in this runtime.');
  }
  const cs = new CompressionStream('deflate');
  const writer = cs.writable.getWriter();
  const copy = new Uint8Array(raw);
  void writer.write(copy).then(() => writer.close());

  const reader = cs.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

interface PaletteColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

function buildMedianCutPalette(rgba: Uint8ClampedArray, maxColors: number): PaletteColor[] {
  const pixelCount = rgba.length / 4;
  const maxSamples = 24000;
  const stride = Math.max(1, Math.floor(pixelCount / maxSamples));

  const samples: number[] = [];
  for (let i = 0; i < pixelCount; i += stride) {
    samples.push(i * 4);
  }

  let buckets: number[][] = [samples];

  while (buckets.length < maxColors) {
    let splitIdx = -1;
    let bestRange = -1;
    let bestChannel = 0;

    for (let b = 0; b < buckets.length; b++) {
      const bucket = buckets[b];
      if (bucket.length < 2) continue;

      let minR = 255, maxR = 0;
      let minG = 255, maxG = 0;
      let minB = 255, maxB = 0;
      let minA = 255, maxA = 0;

      for (let i = 0; i < bucket.length; i++) {
        const off = bucket[i];
        const r = rgba[off];
        const g = rgba[off + 1];
        const bl = rgba[off + 2];
        const a = rgba[off + 3];
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (g < minG) minG = g;
        if (g > maxG) maxG = g;
        if (bl < minB) minB = bl;
        if (bl > maxB) maxB = bl;
        if (a < minA) minA = a;
        if (a > maxA) maxA = a;
      }

      const ranges = [maxR - minR, maxG - minG, maxB - minB, (maxA - minA) * 1.5];
      for (let ch = 0; ch < 4; ch++) {
        if (ranges[ch] > bestRange) {
          bestRange = ranges[ch];
          splitIdx = b;
          bestChannel = ch;
        }
      }
    }

    if (splitIdx === -1 || bestRange <= 1) break;

    const target = buckets[splitIdx];
    target.sort((ia, ib) => rgba[ia + bestChannel] - rgba[ib + bestChannel]);
    const mid = target.length >> 1;
    const left = target.slice(0, mid);
    const right = target.slice(mid);
    buckets.splice(splitIdx, 1, left, right);
  }

  return buckets.map((bucket) => {
    let sumR = 0, sumG = 0, sumB = 0, sumA = 0;
    for (let i = 0; i < bucket.length; i++) {
      const off = bucket[i];
      sumR += rgba[off];
      sumG += rgba[off + 1];
      sumB += rgba[off + 2];
      sumA += rgba[off + 3];
    }
    const len = Math.max(1, bucket.length);
    return {
      r: Math.round(sumR / len),
      g: Math.round(sumG / len),
      b: Math.round(sumB / len),
      a: Math.round(sumA / len),
    };
  });
}

function mapPixelsToPalette(
  rgba: Uint8ClampedArray,
  palette: PaletteColor[]
): Uint8Array {
  const pixelCount = rgba.length / 4;
  const indices = new Uint8Array(pixelCount);
  const cache = new Map<number, number>();

  for (let i = 0; i < pixelCount; i++) {
    const off = i * 4;
    const r = rgba[off];
    const g = rgba[off + 1];
    const b = rgba[off + 2];
    const a = rgba[off + 3];

    // Quantized 16-bit lookup key (4 bits per channel) for fast caching
    const key = ((r >> 4) << 12) | ((g >> 4) << 8) | ((b >> 4) << 4) | (a >> 4);
    const cached = cache.get(key);
    if (cached !== undefined) {
      indices[i] = cached;
      continue;
    }

    let bestIdx = 0;
    let bestDist = Infinity;
    for (let p = 0; p < palette.length; p++) {
      const pal = palette[p];
      const dr = r - pal.r;
      const dg = g - pal.g;
      const db = b - pal.b;
      const da = a - pal.a;
      const dist = dr * dr + dg * dg + db * db + da * da * 2;
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = p;
        if (dist === 0) break;
      }
    }
    cache.set(key, bestIdx);
    indices[i] = bestIdx;
  }

  return indices;
}

export async function compressRgbaToIndexedPng(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  quality: number
): Promise<Uint8Array> {
  const maxColors =
    quality >= 0.85 ? 256 : quality >= 0.65 ? 128 : quality >= 0.45 ? 64 : 32;

  const palette = buildMedianCutPalette(rgba, maxColors);
  const indices = mapPixelsToPalette(rgba, palette);

  // Build scanlines with filter byte 0x00 per row
  const rowStride = width + 1;
  const rawScanlines = new Uint8Array(rowStride * height);
  for (let y = 0; y < height; y++) {
    const dstStart = y * rowStride;
    rawScanlines[dstStart] = 0; // filter None
    const srcStart = y * width;
    rawScanlines.set(indices.subarray(srcStart, srcStart + width), dstStart + 1);
  }

  const compressedIdat = await deflateZlib(rawScanlines);

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 3; // color type 3 = indexed palette
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const plte = new Uint8Array(palette.length * 3);
  let hasAlpha = false;
  for (let i = 0; i < palette.length; i++) {
    plte[i * 3] = palette[i].r;
    plte[i * 3 + 1] = palette[i].g;
    plte[i * 3 + 2] = palette[i].b;
    if (palette[i].a < 255) hasAlpha = true;
  }

  const chunks: Uint8Array[] = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    makePngChunk('IHDR', ihdr),
    makePngChunk('PLTE', plte),
  ];

  if (hasAlpha) {
    const trns = new Uint8Array(palette.length);
    for (let i = 0; i < palette.length; i++) {
      trns[i] = palette[i].a;
    }
    chunks.push(makePngChunk('tRNS', trns));
  }

  chunks.push(makePngChunk('IDAT', compressedIdat));
  chunks.push(makePngChunk('IEND', new Uint8Array(0)));

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const png = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    png.set(chunk, offset);
    offset += chunk.length;
  }
  return png;
}
