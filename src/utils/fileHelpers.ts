import JSZip from 'jszip';
import { ProcessedArtifact, UploadedFileItem } from '../types/tools';

export function generateId(prefix = 'ff'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  const value = bytes / Math.pow(k, i);
  return `${value.toFixed(i === 0 ? 0 : 1)} ${sizes[i]}`;
}

export function getCompressionRatioText(originalSize?: number, newSize?: number): string | null {
  if (!originalSize || !newSize || originalSize <= 0) return null;
  const diff = originalSize - newSize;
  const pct = Math.round((diff / originalSize) * 100);
  if (pct > 0) return `${pct}% smaller`;
  if (pct < 0) return `${Math.abs(pct)}% larger`;
  return 'Same size';
}

export function stripExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx > 0 ? filename.slice(0, idx) : filename;
}

export async function readFileAsUint8Array(file: File): Promise<Uint8Array> {
  const buffer = await file.arrayBuffer();
  return new Uint8Array(buffer);
}

export function sortUploadedFiles(
  items: UploadedFileItem[],
  direction: 'asc' | 'desc'
): UploadedFileItem[] {
  return [...items].sort((a, b) => {
    const cmp = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    return direction === 'asc' ? cmp : -cmp;
  });
}

export function reorderArray<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  const copy = [...items];
  const [removed] = copy.splice(fromIndex, 1);
  if (removed === undefined) return copy;
  copy.splice(toIndex, 0, removed);
  return copy;
}

export function createBlobUrl(data: Uint8Array, mimeType: string): string {
  const copy = new Uint8Array(data);
  const blob = new Blob([copy.buffer], { type: mimeType });
  return URL.createObjectURL(blob);
}

export function downloadUint8Array(data: Uint8Array, filename: string, mimeType: string): void {
  const url = createBlobUrl(data, mimeType);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function createZipFromArtifacts(
  artifacts: ProcessedArtifact[],
  zipFilename = 'formatflow_output.zip'
): Promise<ProcessedArtifact> {
  const zip = new JSZip();
  const usedNames = new Map<string, number>();

  for (const item of artifacts) {
    let targetName = item.filename;
    const count = usedNames.get(targetName) ?? 0;
    if (count > 0) {
      const dot = targetName.lastIndexOf('.');
      const base = dot > 0 ? targetName.slice(0, dot) : targetName;
      const ext = dot > 0 ? targetName.slice(dot) : '';
      targetName = `${base}_${count + 1}${ext}`;
    }
    usedNames.set(item.filename, count + 1);
    zip.file(targetName, item.data);
  }

  const zipBytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  return {
    id: generateId('zip'),
    filename: zipFilename,
    mimeType: 'application/zip',
    data: zipBytes,
    size: zipBytes.byteLength,
    meta: `${artifacts.length} file${artifacts.length === 1 ? '' : 's'} archived`,
  };
}

export function parsePageRanges(rangeInput: string, totalPages: number): number[][] {
  const cleaned = rangeInput.trim();
  if (!cleaned) {
    throw new Error('Please enter at least one page or page range (e.g., 1-3, 5).');
  }

  const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean);
  const groups: number[][] = [];

  for (const part of parts) {
    if (part.includes('-')) {
      const [startStr, endStr, ...extra] = part.split('-').map((s) => s.trim());
      if (extra.length > 0 || !startStr || !endStr) {
        throw new Error(`Invalid range syntax: "${part}". Use format like "1-3".`);
      }
      const start = Number(startStr);
      const end = Number(endStr);
      if (!Number.isInteger(start) || !Number.isInteger(end)) {
        throw new Error(`Invalid page number in range "${part}".`);
      }
      if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
        throw new Error(`Range "${part}" is out of bounds (document has ${totalPages} pages).`);
      }
      if (start > end) {
        throw new Error(`Range "${part}" has start greater than end.`);
      }
      const pages: number[] = [];
      for (let p = start; p <= end; p++) {
        pages.push(p - 1);
      }
      groups.push(pages);
    } else {
      const page = Number(part);
      if (!Number.isInteger(page) || page < 1 || page > totalPages) {
        throw new Error(`Page "${part}" is out of bounds (document has ${totalPages} pages).`);
      }
      groups.push([page - 1]);
    }
  }

  return groups;
}
