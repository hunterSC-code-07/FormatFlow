import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  deleteWorkerJob,
  fetchWorkerHealth,
  getWorkerBaseUrl,
  setWorkerBaseUrl,
  submitWorkerJsonJob,
} from '../services/workerClient';
import { getCloudConfig, saveCloudConfig } from '../services/cloudStorage';

describe('workerClient & cloudStorage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('persists and normalizes worker base URL', () => {
    expect(getWorkerBaseUrl()).toBe('http://localhost:8000');
    setWorkerBaseUrl('http://127.0.0.1:8080///');
    expect(getWorkerBaseUrl()).toBe('http://127.0.0.1:8080');
  });

  it('handles offline worker health check gracefully', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Connection refused'));
    const status = await fetchWorkerHealth('http://localhost:8000');
    expect(status.online).toBe(false);
    expect(status.error).toMatch(/Connection refused/);
  });

  it('submits JSON job, fetches artifact bytes, and supports instant deletion', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            job_id: 'abc123def456',
            filename: 'webpage.pdf',
            mime_type: 'application/pdf',
            size: 4,
            expires_at: 2_000_000,
            download_url: '/api/v1/jobs/abc123def456/download',
            delete_url: '/api/v1/jobs/abc123def456',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(new Response(new Uint8Array([37, 80, 68, 70]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ deleted: true }), { status: 200 }));

    const artifact = await submitWorkerJsonJob(
      '/api/v1/convert/html-to-pdf',
      { url: 'https://example.com' },
      'http://localhost:8000'
    );
    expect(artifact.filename).toBe('webpage.pdf');
    expect(artifact.serverJobId).toBe('abc123def456');
    expect(artifact.size).toBe(4);

    const deleted = await deleteWorkerJob('abc123def456', 'http://localhost:8000');
    expect(deleted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('persists cloud storage configuration in localStorage', () => {
    saveCloudConfig({
      googleClientId: 'client-123',
      googleApiKey: 'key-456',
      dropboxAppKey: 'dbx-789',
    });
    expect(getCloudConfig()).toEqual({
      googleClientId: 'client-123',
      googleApiKey: 'key-456',
      dropboxAppKey: 'dbx-789',
    });
  });
});
