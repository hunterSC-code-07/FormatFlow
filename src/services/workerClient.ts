import { ProcessedArtifact } from '../types/tools';
import { createBlobUrl, generateId } from '../utils/fileHelpers';

export interface WorkerCapabilities {
  libreoffice: boolean;
  ghostscript: boolean;
  qpdf: boolean;
  mupdf: boolean;
  libvips: boolean;
  imagemagick: boolean;
  playwright: boolean;
}

export interface WorkerHealthStatus {
  online: boolean;
  url: string;
  ttlSeconds?: number;
  maxUploadMb?: number;
  capabilities?: WorkerCapabilities;
  error?: string;
}

export interface WorkerJobResponse {
  job_id: string;
  filename: string;
  mime_type: string;
  size: number;
  original_size?: number | null;
  expires_at: number;
  download_url: string;
  delete_url: string;
}

const WORKER_URL_KEY = 'formatflow_worker_url';

export function getWorkerBaseUrl(): string {
  try {
    const saved = localStorage.getItem(WORKER_URL_KEY);
    if (saved && saved.trim()) return saved.trim().replace(/\/+$/, '');
  } catch {
    // ignore storage access errors
  }
  const envUrl = import.meta.env.VITE_WORKER_API_URL as string | undefined;
  return (envUrl?.trim() || 'http://localhost:8000').replace(/\/+$/, '');
}

export function setWorkerBaseUrl(url: string): string {
  const normalized = url.trim().replace(/\/+$/, '') || 'http://localhost:8000';
  try {
    localStorage.setItem(WORKER_URL_KEY, normalized);
  } catch {
    // ignore
  }
  return normalized;
}

export async function fetchWorkerHealth(baseUrl = getWorkerBaseUrl()): Promise<WorkerHealthStatus> {
  try {
    const resp = await fetch(`${baseUrl}/api/v1/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(3500),
    });
    if (!resp.ok) {
      return { online: false, url: baseUrl, error: `Worker returned HTTP ${resp.status}` };
    }
    const data = (await resp.json()) as {
      ttl_seconds?: number;
      max_upload_mb?: number;
      capabilities?: WorkerCapabilities;
    };
    return {
      online: true,
      url: baseUrl,
      ttlSeconds: data.ttl_seconds,
      maxUploadMb: data.max_upload_mb,
      capabilities: data.capabilities,
    };
  } catch (err) {
    return {
      online: false,
      url: baseUrl,
      error: err instanceof Error ? err.message : 'Unable to reach worker service',
    };
  }
}

async function parseErrorDetail(resp: Response): Promise<string> {
  try {
    const json = (await resp.json()) as { detail?: string };
    if (json.detail) return json.detail;
  } catch {
    // fallback to status text
  }
  return `Worker request failed (HTTP ${resp.status})`;
}

async function fetchArtifactFromJob(
  baseUrl: string,
  job: WorkerJobResponse
): Promise<ProcessedArtifact> {
  const dlResp = await fetch(`${baseUrl}${job.download_url}`);
  if (!dlResp.ok) {
    throw new Error(`Failed to download processed output (HTTP ${dlResp.status}).`);
  }
  const buffer = await dlResp.arrayBuffer();
  const data = new Uint8Array(buffer);
  return {
    id: generateId('wjob'),
    filename: job.filename,
    mimeType: job.mime_type,
    data,
    size: data.byteLength,
    originalSize: job.original_size ?? undefined,
    previewUrl: job.mime_type.startsWith('image/')
      ? createBlobUrl(data, job.mime_type)
      : undefined,
    meta: 'Processed by Docker CLI Worker',
    serverJobId: job.job_id,
    serverExpiresAt: job.expires_at,
  };
}

export async function submitWorkerFileJob(
  endpoint: string,
  file: File,
  fields: Record<string, string | number> = {},
  baseUrl = getWorkerBaseUrl()
): Promise<ProcessedArtifact> {
  const form = new FormData();
  form.append('file', file);
  for (const [k, v] of Object.entries(fields)) {
    form.append(k, String(v));
  }

  const resp = await fetch(`${baseUrl}${endpoint}`, {
    method: 'POST',
    body: form,
  });
  if (!resp.ok) {
    throw new Error(await parseErrorDetail(resp));
  }
  const job = (await resp.json()) as WorkerJobResponse;
  return fetchArtifactFromJob(baseUrl, job);
}

export async function submitWorkerJsonJob(
  endpoint: string,
  payload: Record<string, unknown>,
  baseUrl = getWorkerBaseUrl()
): Promise<ProcessedArtifact> {
  const resp = await fetch(`${baseUrl}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    throw new Error(await parseErrorDetail(resp));
  }
  const job = (await resp.json()) as WorkerJobResponse;
  return fetchArtifactFromJob(baseUrl, job);
}

export async function deleteWorkerJob(
  jobId: string,
  baseUrl = getWorkerBaseUrl()
): Promise<boolean> {
  const resp = await fetch(`${baseUrl}/api/v1/jobs/${jobId}`, {
    method: 'DELETE',
  });
  return resp.ok;
}
