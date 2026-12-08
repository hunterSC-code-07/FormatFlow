import { ProcessedArtifact } from '../types/tools';
import { createBlobUrl, generateId } from '../utils/fileHelpers';

export interface AiCapabilities {
  tesseract: boolean;
  pytesseract: boolean;
  paddleocr: boolean;
  rembg: boolean;
  realesrgan: boolean;
  llm_configured: boolean;
  pillow: boolean;
  pypdf: boolean;
}

export interface AiHealthStatus {
  online: boolean;
  url: string;
  ttlSeconds?: number;
  capabilities?: AiCapabilities;
  error?: string;
}

export interface PdfSummaryResponse {
  summary: string;
  key_points: string[];
  engine: string;
  page_count?: number;
}

const AI_URL_KEY = 'formatflow_ai_url';

export function getAiBaseUrl(): string {
  try {
    const saved = localStorage.getItem(AI_URL_KEY);
    if (saved && saved.trim()) return saved.trim().replace(/\/+$/, '');
  } catch {
    // ignore
  }
  const envUrl = import.meta.env.VITE_AI_API_URL as string | undefined;
  return (envUrl?.trim() || 'http://localhost:8001').replace(/\/+$/, '');
}

export function setAiBaseUrl(url: string): string {
  const normalized = url.trim().replace(/\/+$/, '') || 'http://localhost:8001';
  try {
    localStorage.setItem(AI_URL_KEY, normalized);
  } catch {
    // ignore
  }
  return normalized;
}

export async function fetchAiHealth(baseUrl = getAiBaseUrl()): Promise<AiHealthStatus> {
  try {
    const resp = await fetch(`${baseUrl}/api/v1/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(3500),
    });
    if (!resp.ok) {
      return { online: false, url: baseUrl, error: `AI service returned HTTP ${resp.status}` };
    }
    const data = (await resp.json()) as {
      ttl_seconds?: number;
      capabilities?: AiCapabilities;
    };
    return {
      online: true,
      url: baseUrl,
      ttlSeconds: data.ttl_seconds,
      capabilities: data.capabilities,
    };
  } catch (err) {
    return {
      online: false,
      url: baseUrl,
      error: err instanceof Error ? err.message : 'Unable to reach AI microservice',
    };
  }
}

async function parseAiError(resp: Response): Promise<string> {
  try {
    const json = (await resp.json()) as { detail?: string };
    if (json.detail) return json.detail;
  } catch {
    // ignore
  }
  return `AI request failed (HTTP ${resp.status})`;
}

async function downloadAiJobArtifact(
  baseUrl: string,
  job: {
    job_id: string;
    filename: string;
    mime_type: string;
    original_size?: number | null;
    expires_at: number;
    download_url: string;
    engine?: string;
    width?: number;
    height?: number;
  }
): Promise<ProcessedArtifact> {
  const dlResp = await fetch(`${baseUrl}${job.download_url}`);
  if (!dlResp.ok) {
    throw new Error(`Failed to download AI artifact (HTTP ${dlResp.status}).`);
  }
  const data = new Uint8Array(await dlResp.arrayBuffer());
  const dimsText = job.width && job.height ? ` · ${job.width} × ${job.height} px` : '';
  return {
    id: generateId('ai'),
    filename: job.filename,
    mimeType: job.mime_type,
    data,
    size: data.byteLength,
    originalSize: job.original_size ?? undefined,
    previewUrl: job.mime_type.startsWith('image/')
      ? createBlobUrl(data, job.mime_type)
      : undefined,
    meta: `Engine: ${job.engine ?? 'ai'}${dimsText}`,
    serverJobId: job.job_id,
    serverExpiresAt: job.expires_at,
  };
}

export async function runOcrPdfAi(
  file: File,
  tier: 'standard' | 'advanced',
  language: string,
  baseUrl = getAiBaseUrl()
): Promise<{ artifact: ProcessedArtifact; extractedText: string }> {
  const form = new FormData();
  form.append('file', file);
  form.append('tier', tier);
  form.append('language', language);

  const resp = await fetch(`${baseUrl}/api/v1/ai/ocr-pdf`, { method: 'POST', body: form });
  if (!resp.ok) throw new Error(await parseAiError(resp));
  const payload = await resp.json();
  const artifact = await downloadAiJobArtifact(baseUrl, payload);
  return { artifact, extractedText: payload.extracted_text ?? '' };
}

export async function runSummarizePdfAi(
  file: File,
  tier: 'standard' | 'advanced',
  baseUrl = getAiBaseUrl()
): Promise<PdfSummaryResponse> {
  const form = new FormData();
  form.append('file', file);
  form.append('tier', tier);
  const resp = await fetch(`${baseUrl}/api/v1/ai/summarize-pdf`, { method: 'POST', body: form });
  if (!resp.ok) throw new Error(await parseAiError(resp));
  return (await resp.json()) as PdfSummaryResponse;
}

export async function runTranslatePdfAi(
  file: File,
  targetLanguage: string,
  baseUrl = getAiBaseUrl()
): Promise<{ artifact: ProcessedArtifact; preview: string }> {
  const form = new FormData();
  form.append('file', file);
  form.append('target_language', targetLanguage);
  const resp = await fetch(`${baseUrl}/api/v1/ai/translate-pdf`, { method: 'POST', body: form });
  if (!resp.ok) throw new Error(await parseAiError(resp));
  const payload = await resp.json();
  const artifact = await downloadAiJobArtifact(baseUrl, payload);
  return { artifact, preview: payload.translated_preview ?? '' };
}

export async function runRemoveBackgroundAi(
  file: File,
  baseUrl = getAiBaseUrl()
): Promise<ProcessedArtifact> {
  const form = new FormData();
  form.append('file', file);
  const resp = await fetch(`${baseUrl}/api/v1/ai/remove-background`, { method: 'POST', body: form });
  if (!resp.ok) throw new Error(await parseAiError(resp));
  const payload = await resp.json();
  return downloadAiJobArtifact(baseUrl, payload);
}

export async function runUpscaleImageAi(
  file: File,
  scale: 2 | 4,
  outputFormat: 'png' | 'jpg',
  baseUrl = getAiBaseUrl()
): Promise<ProcessedArtifact> {
  const form = new FormData();
  form.append('file', file);
  form.append('scale', String(scale));
  form.append('output_format', outputFormat);
  const resp = await fetch(`${baseUrl}/api/v1/ai/upscale-image`, { method: 'POST', body: form });
  if (!resp.ok) throw new Error(await parseAiError(resp));
  const payload = await resp.json();
  return downloadAiJobArtifact(baseUrl, payload);
}

export async function deleteAiJob(jobId: string, baseUrl = getAiBaseUrl()): Promise<boolean> {
  const resp = await fetch(`${baseUrl}/api/v1/jobs/${jobId}`, { method: 'DELETE' });
  return resp.ok;
}
